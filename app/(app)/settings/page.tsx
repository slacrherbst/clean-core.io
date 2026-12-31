'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useRouter } from 'next/navigation';
import {
  ArrowRight, Ban, CheckCircle2, Copy, Edit2, Eye, EyeOff, Gauge, Key, Loader2, PencilLine,
  LockKeyhole, LockKeyholeOpen, Server, ShieldCheck, Smartphone, Trash2, User,
} from 'lucide-react';
import { serverTimestamp } from 'firebase/firestore';
import { formatTextDate } from '@/lib/format';
import { createWithinCeiling } from '@/lib/write-ceiling';
import { getDb, getAuth, handleFirestoreError, OperationType } from '@/lib/firebase';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  getMultiFactorResolver,
  multiFactor,
  sendEmailVerification,
  signOut,
  TotpMultiFactorGenerator,
  updatePassword as firebaseUpdatePassword,
  type TotpSecret,
  type User as FirebaseUser,
} from 'firebase/auth';
import ModelStagesCard from '@/components/ModelStagesCard';
import { byokAllowed } from '@/lib/byok-eligibility';
import OwnKeyProviderChoice from '@/components/settings/OwnKeyProviderChoice';
import { ByokAddendumAcceptance, OwnKeyAutoSteps, OwnKeyNotices, OwnKeyProviderSuspended, OwnKeyUntested } from '@/components/settings/OwnKeyTerms';
import { BYOK_ADDENDUM_VERSION, addendumRequired, type ByokAddendumLanguage } from '@/lib/byok-addendum';
import { ownKeyCounts } from '@/lib/run-quota-rule';
import { useModelAvailability } from '@/hooks/useModelAvailability';
import { KEY_PLACEHOLDER, PLATFORM_PROVIDER, PROVIDER_LABEL, offeredKeyProviders, ownKeyProviderOf, type ModelKeyProvider } from '@/lib/model-providers';
import CommunityMailCard from '@/components/CommunityMailCard';
import CcButton from '@/components/cc/Button';
import CcLinkButton from '@/components/cc/LinkButton';
import CcDialog from '@/components/cc/Dialog';
import CcField, { CC_CONTROL_HEIGHT, type CcValueState } from '@/components/cc/Field';
import CcMessageBox from '@/components/cc/MessageBox';
import CcMessageStrip from '@/components/cc/MessageStrip';
import CcToast from '@/components/cc/Toast';
import {
  Actions, AnchorChips, Body, Card, CardTitle, ChipButton, Closing, Columns, FieldError, FieldGap, FieldGrid, FootNotes,
  FormCard, Hint, KeyValues, Opening, Page, Pill, Placeholder, PointList, Section, SelectField, SplitCard, StepList,
  Strength, Strip, Switch, TextArea, TextButton, TextField, UiButton, WideField, WordLink,
} from '@/components/ui393';
import type { SemanticState } from '@/lib/provenance';
import { cn } from '@/lib/utils';
import { COMMUNITY_QUOTA_FALLBACK, OWN_KEY_HREF, runsLeftLabel } from '@/lib/run-quota-rule';
import { signInLinkFor } from '@/lib/return-path';
import { END_CONTRACT_CONFIRM_LABEL, END_CONTRACT_ID, END_CONTRACT_LABEL, END_CONTRACT_LABEL_DE, quotedDeclaration } from '@/lib/contract-withdrawal';
import { CONSENT_TEXTS } from '@/lib/legal/consent-texts';
import { withdrawalReceiptPendingMessage } from '@/lib/messages/model-consent';

/** A quiet block inside a card — a note, an explanation, the strength meter. */
const INSET = 'rounded-cc-row border border-cc-line bg-cc-surface-muted p-4';
/** The two cards a link can name (roadmap 3.0.21 (3)): the own key, and the two-factor it needs. */
const OWN_KEY_ID = OWN_KEY_HREF.slice(OWN_KEY_HREF.indexOf('#') + 1);
const SIGN_IN_SECURITY_ID = 'sign-in-security';
/**
 * The sections of the page, in the order of the accepted mock-up `docs/roadmap/settings-next-mockup.html` (ADR-139):
 * profile, sign-in security, AI model, the SAP test system, mail and assistant, and ending the account last.
 */
const PROFILE_ID = 'profile';
const AI_MODEL_ID = 'ai-model';
const SAP_SYSTEM_ID = 'sap-test-system';
const PREFS_ID = 'mail-and-assistant';
const END_ID = 'end-account';
const BTP_PLACEHOLDER = `{
  "Name": "S4_CLOUDSANDBOX",
  "Type": "HTTP",
  "URL": "https://my300120-api.s4hana.cloud.sap",
  "Authentication": "OAuth2ClientCredentials",
  "tokenServiceURL": "https://mysubaccount.authentication.eu10.hana.ondemand.com/oauth/token",
  "clientId": "sb-clone-xxxx...",
  "clientSecret": "...",
  "ProxyType": "Internet"
}`;

/**
 * One text input in a dialog of this page: `CcField` around a native `<input>`, and for a
 * secret the button that shows it. Declared outside the page so a re-render of
 * the page does not remount the input and lose the caret.
 */
function SettingsInput({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  placeholder,
  autoComplete,
  inputMode,
  maxLength,
  help,
  valueState,
  message,
  mono = false,
  autoFocus = false,
  reveal,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'password' | 'url';
  required?: boolean;
  placeholder?: string;
  autoComplete?: string;
  inputMode?: 'numeric' | 'text';
  maxLength?: number;
  help?: React.ReactNode;
  valueState?: CcValueState;
  message?: React.ReactNode;
  mono?: boolean;
  autoFocus?: boolean;
  /** A secret with a show/hide button: its state and the button's name. */
  reveal?: { shown: boolean; onToggle: () => void; label: string };
}) {
  return (
    <CcField label={label} required={required} help={help} valueState={valueState} message={message}>
      {(control) => (
        <div className="relative">
          <input
            id={control.id}
            type={reveal ? (reveal.shown ? 'text' : 'password') : type}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            required={control.required}
            aria-required={control.ariaRequired}
            aria-invalid={control.invalid || undefined}
            aria-describedby={control.describedBy}
            placeholder={placeholder}
            autoComplete={autoComplete}
            inputMode={inputMode}
            maxLength={maxLength}
            autoFocus={autoFocus}
            className={cn(control.className, CC_CONTROL_HEIGHT.compact, reveal && 'pr-10', mono && 'font-cc-mono tracking-wider')}
          />
          {reveal ? (
            <button
              type="button"
              onClick={reveal.onToggle}
              aria-label={reveal.label}
              aria-pressed={reveal.shown}
              className="absolute top-1/2 right-1 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-cc-row text-cc-ink-muted hover:text-cc-ink"
            >
              {reveal.shown ? <EyeOff size={16} aria-hidden={true} /> : <Eye size={16} aria-hidden={true} />}
            </button>
          ) : null}
        </div>
      )}
    </CcField>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { profile, loading, updateProfile } = useUserProfile();
  // Who may bring their own key: one list, shared with the routes that store and
  // test it (lib/byok-eligibility.ts, roadmap 3.0.13 c).
  const isPilotTier = byokAllowed(profile);
  // `/settings#own-key` arrives before the cards exist (they wait for the
  // profile), so the browser's own jump finds nothing: bring the named card into
  // view once the page has drawn it (roadmap 3.0.21 (3)).
  useEffect(() => {
    if (loading) return;
    const id = window.location.hash.slice(1);
    if (id !== OWN_KEY_ID && id !== SIGN_IN_SECURITY_ID) return;
    const frame = window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
    return () => window.cancelAnimationFrame(frame);
  }, [loading]);
  const [isEditing, setIsEditing] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  
  // Support ticket state
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSendingTicket, setIsSendingTicket] = useState(false);
  const [ticketStatus, setTicketStatus] = useState<'idle' | 'success' | 'error'>('idle');

  // Own model key (BYOK) states. Roadmap 3.0.15: the key is Gemini's or
  // Anthropic's; the saved key's provider is read from the profile (a key
  // saved before 3.0.15 names none and is Gemini's).
  const savedKeyProvider = ownKeyProviderOf(profile);
  const savedProvider: ModelKeyProvider | null =
    savedKeyProvider === null || savedKeyProvider === 'unknown' ? null : savedKeyProvider;
  const [chosenProvider, setChosenProvider] = useState<ModelKeyProvider | null>(null);
  // A new key is only ever of an offered provider: a saved key of one that is
  // not enabled (an Anthropic key stored on dev before Fassung 1.1) is still
  // shown as saved, but the form does not preselect it for a save.
  const keyProvider: ModelKeyProvider =
    chosenProvider ?? (savedProvider && offeredKeyProviders().includes(savedProvider) ? savedProvider : 'gemini');
  // The provider the last successful key test spoke to (the route says which).
  const [testedProvider, setTestedProvider] = useState<ModelKeyProvider>('gemini');
  const [geminiKey, setGeminiKey] = useState('');
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [keySaved, setKeySaved] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [isValidatingKey, setIsValidatingKey] = useState(false);
  const [validationStatus, setValidationStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [validationError, setValidationError] = useState('');
  const [isDeletingKey, setIsDeletingKey] = useState(false);
  // Replaces the browser's `confirm` before removing the key, and its `alert`s
  // after a refused save or removal (DESIGN.md §2.6).
  const [confirmDeleteKey, setConfirmDeleteKey] = useState(false);
  const [keyError, setKeyError] = useState('');
  // 3.0.21 — the Additional Agreement on Own Model Keys (an Anthropic key is
  // stored only with it accepted), the automatic-steps switch per key, and the
  // operator's per-provider switch-off (`lib/byok-addendum.ts`).
  const [addendumAccepted, setAddendumAccepted] = useState(false);
  const [addendumLanguage, setAddendumLanguage] = useState<ByokAddendumLanguage>('en');
  const [autoStepsBusy, setAutoStepsBusy] = useState(false);
  const keyAvailability = useModelAvailability();
  const ownKeyTested = ownKeyCounts(profile);

  // GDPR Account Deletion
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  // The three browser prompts of the erasure — address, authenticator code,
  // password — are fields of one message box now. The same checks run on the
  // same values, in the same order, before the same calls.
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deleteEmail, setDeleteEmail] = useState('');
  const [deleteMfaCode, setDeleteMfaCode] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteEmailError, setDeleteEmailError] = useState('');
  const [deleteCodeError, setDeleteCodeError] = useState('');
  const [deletePasswordError, setDeletePasswordError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [accountErased, setAccountErased] = useState(false);

  // C13 (Terms section 13; A6 of 3.0.21): the withdrawal path, its own form
  // beside the generic deletion. It shows name, account address and contract;
  // the binding button is "Confirm withdrawal · Widerruf bestätigen".
  const [showWithdrawal, setShowWithdrawal] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [withdrawMfaCode, setWithdrawMfaCode] = useState('');
  const [withdrawPassword, setWithdrawPassword] = useState('');
  const [withdrawCodeError, setWithdrawCodeError] = useState('');
  const [withdrawPasswordError, setWithdrawPasswordError] = useState('');
  const [withdrawError, setWithdrawError] = useState('');
  // B8 (legal review 06.11.2026): received and effective, the receipt queued — when it was received.
  const [withdrawReceivedAt, setWithdrawReceivedAt] = useState<string | null>(null);

  // "Withdraw from / end the contract" in the footer links to
  // `/settings#end-contract`, which brings the withdrawal entry into view with
  // the withdrawal form open. Nothing is sent before the form is confirmed.
  useEffect(() => {
    if (loading || !profile) return;
    if (window.location.hash.slice(1) !== END_CONTRACT_ID) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(END_CONTRACT_ID)?.scrollIntoView({ block: 'start' });
      setShowWithdrawal(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, profile]);

  // BYOT (Bring Your Own Tenant) States
  const [byotMotivation, setByotMotivation] = useState('');
  const [isRequestingByot, setIsRequestingByot] = useState(false);
  const [byotStatus, setByotStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [byotError, setByotError] = useState('');

  // Live Tenant Configuration States (for approved users)
  const [s4Url, setS4Url] = useState('');
  const [s4Username, setS4Username] = useState('');
  const [s4Password, setS4Password] = useState('');
  const [s4AuthType, setS4AuthType] = useState<'basic' | 'oauth2' | 'sap_hub' | 'btp_destination'>('basic');
  const [s4TokenUrl, setS4TokenUrl] = useState('');
  const [btpDestinationJson, setBtpDestinationJson] = useState('');
  const [showS4Password, setShowS4Password] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connected' | 'failed'>('disconnected');
  const [connectionMessage, setConnectionMessage] = useState('');
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  // System Preferences States. `backupEnabled` and `landingPageDefault` are
  // no longer offered or written: nothing in the product read either of them
  // (see the comment at the card).
  const [desktopChatbotEnabled, setDesktopChatbotEnabled] = useState<boolean>(false);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [prefsSaved, setPrefsSaved] = useState(false);
  const [prefsError, setPrefsError] = useState('');
  // Stable, so the toast's four-second timer is not restarted by every render.
  const dismissPrefsSaved = useCallback(() => setPrefsSaved(false), []);

  // Change Password States
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [pwChangeStatus, setPwChangeStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [pwChangeError, setPwChangeError] = useState('');
  // With a second factor enrolled, Firebase answers the re-authentication with
  // auth/multi-factor-auth-required; the code resolves it.
  const [pwChangeMfaCode, setPwChangeMfaCode] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);

  // 2FA Setup States — the factor is Firebase's own TOTP multi-factor
  // (roadmap 0.13): the secret is generated by and enrolled with Firebase Auth
  // from this browser; the server only takes note afterwards (/api/mfa/enrolled).
  const [showMfaSetup, setShowMfaSetup] = useState(false);
  const [mfaSetupStep, setMfaSetupStep] = useState<1 | 2 | 3>(1);
  const [totpSecret, setTotpSecret] = useState<TotpSecret | null>(null);
  const [tempMfaSecret, setTempMfaSecret] = useState('');
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');
  const [mfaSetupError, setMfaSetupError] = useState('');
  // What used to be a browser `alert` when the setup could not even start.
  const [mfaStartError, setMfaStartError] = useState('');
  const [isVerifyingMfa, setIsVerifyingMfa] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  /**
   * What the last copy in the second-factor setup actually did.
   *
   * It used to say "copied to clipboard!" in a browser alert without waiting
   * for the write to resolve — so a clipboard the browser refused (an insecure
   * context, a denied permission) still reported success, and the person went
   * on to paste nothing (UX review of 52f171091948, 1b363262f915).
   */
  // Which copy failed is kept: the recovery for the link is not the recovery
  // for the key.
  const [mfaCopied, setMfaCopied] = useState<'idle' | 'secret' | 'link' | 'failed-secret' | 'failed-link'>('idle');
  const copyMfa = async (what: 'secret' | 'link', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMfaCopied(what);
    } catch {
      setMfaCopied(what === 'secret' ? 'failed-secret' : 'failed-link');
    }
  };
  const [verificationMailSent, setVerificationMailSent] = useState(false);
  // What Firebase Auth says, as opposed to the profile flag: an account whose
  // flag predates Firebase's factor shows "set up again", not "enabled".
  const [enrolledFactorCount, setEnrolledFactorCount] = useState<number | null>(null);

  // 2FA Disable States
  const [showMfaDisable, setShowMfaDisable] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [mfaDisableCode, setMfaDisableCode] = useState('');
  const [isDisablingMfa, setIsDisablingMfa] = useState(false);
  const [mfaDisableError, setMfaDisableError] = useState('');

  const reconciledRef = useRef(false);
  useEffect(() => {
    const user = getAuth().currentUser;
    if (!user) return;
    const count = multiFactor(user).enrolledFactors.length;
    setEnrolledFactorCount(count);
    // A factor Firebase knows and the profile does not: the setup enrolled it
    // and the server's record of it failed. Recording is idempotent and needs
    // no recency, so it is simply done again here.
    if (count > 0 && profile && profile.mfaEnabled !== true && !reconciledRef.current) {
      reconciledRef.current = true;
      user.getIdToken().then((token) =>
        fetch('/api/mfa/enrolled', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } }),
      ).catch((err) => console.error('[settings] could not record the enrolled factor:', err));
    }
  }, [profile, showMfaSetup, showMfaDisable]);

  /**
   * Re-authenticates the signed-in user the way their account signs in, and
   * resolves the second factor when Firebase asks for it. Firebase's step-up
   * is a fresh sign-in: the token that comes back carries a new auth_time and
   * the factor, which is what the server checks for the sensitive routes.
   */
  const reauthenticateWithFactor = async (user: FirebaseUser, password: string, code: string): Promise<void> => {
    try {
      if (profile?.authMethod === 'password' && user.email) {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
      } else {
        await reauthenticateWithPopup(user, new GoogleAuthProvider());
      }
    } catch (error: any) {
      if (error?.code !== 'auth/multi-factor-auth-required') throw error;
      if (code.length !== 6) throw new Error('Enter the 6-digit code from your authenticator app.');
      const resolver = getMultiFactorResolver(getAuth(), error);
      const hint = resolver.hints.find((h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID) ?? resolver.hints[0];
      await resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code));
    }
  };

  const getPasswordStrength = (pw: string) => {
    let score = 0;
    const feedback: string[] = [];
    if (pw.length >= 8) score++;
    else feedback.push('At least 8 characters');
    
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
    else feedback.push('Uppercase & lowercase letters');
    
    if (/[0-9]/.test(pw)) score++;
    else feedback.push('At least one number');
    
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    else feedback.push('At least one special character');
    
    // The strength is a state, so it takes a state colour — and always its
    // word next to it, never the colour alone (DESIGN.md §1.1, §2.4).
    let label = 'Weak';
    let state: SemanticState = 'error';
    if (score === 2) {
      label = 'Fair';
      state = 'warning';
    } else if (score === 3) {
      label = 'Good';
      state = 'information';
    } else if (score === 4) {
      label = 'Strong';
      state = 'success';
    }

    return { score, label, state, feedback };
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwChangeError('');
    setPwChangeStatus('idle');
    
    if (newPassword !== confirmNewPassword) {
      setPwChangeError('New passwords do not match.');
      setPwChangeStatus('error');
      return;
    }

    const strength = getPasswordStrength(newPassword);
    if (strength.score < 2) {
      setPwChangeError('New password is too weak. Must satisfy at least two guidelines.');
      setPwChangeStatus('error');
      return;
    }

    setIsChangingPassword(true);
    try {
      const auth = getAuth();
      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.email) {
        throw new Error('No authenticated user.');
      }

      // Re-authenticate user first — through the factor when one is enrolled.
      await reauthenticateWithFactor(currentUser, currentPassword, pwChangeMfaCode.replace(/\s+/g, ''));

      // Update password
      await firebaseUpdatePassword(currentUser, newPassword);

      setPwChangeStatus('success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwChangeMfaCode('');
      setTimeout(() => setPwChangeStatus('idle'), 4000);
    } catch (error: any) {
      console.error('Password change error:', error);
      let errorMsg = 'Failed to change password. Please verify your current password.';
      if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        errorMsg = 'Incorrect current password.';
      } else if (error.code === 'auth/weak-password') {
        errorMsg = 'The new password is too weak.';
      } else if (error.code === 'auth/requires-recent-login') {
        errorMsg = 'Security timeout. Please sign out, sign back in, and try again.';
      } else if (error.code === 'auth/invalid-verification-code') {
        errorMsg = 'The authenticator code is not correct. Enter the current 6-digit code.';
      } else if (!error.code && typeof error.message === 'string' && error.message.startsWith('Enter the 6-digit code')) {
        errorMsg = error.message;
      }
      setPwChangeError(errorMsg);
      setPwChangeStatus('error');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleStartMfaSetup = async () => {
    setMfaSetupError('');
    setMfaStartError('');
    try {
      const auth = getAuth();
      const user = auth.currentUser;
      if (!user) throw new Error('No user found.');
      // Firebase refuses a second factor on an unverified address: a stranger
      // could otherwise register someone else's address and lock them out.
      // Google accounts arrive verified; a password account verifies once.
      await user.reload();
      if (!user.emailVerified) {
        setMfaSetupError('Verify your e-mail address first — use the button below, open the link in the mail, then reload this page.');
        setTotpSecret(null);
        setShowMfaSetup(true);
        setMfaSetupStep(1);
        return;
      }
      const session = await multiFactor(user).getSession();
      const secret = await TotpMultiFactorGenerator.generateSecret(session);
      setTotpSecret(secret);
      setTempMfaSecret(secret.secretKey);
      setQrCodeUrl(secret.generateQrCodeUrl(user.email || profile?.email || 'account', 'Clean-Core.io'));
      setMfaSetupStep(1);
      setMfaVerifyCode('');
      setShowMfaSetup(true);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/requires-recent-login') {
        setMfaStartError('For your security, sign out and sign in again, then start the setup.');
        return;
      }
      if (code === 'auth/unverified-email') {
        setMfaSetupError('Verify your e-mail address first — use the button below, open the link in the mail, then reload this page.');
        setTotpSecret(null);
        setShowMfaSetup(true);
        setMfaSetupStep(1);
        return;
      }
      setMfaStartError(err?.message || 'Error starting 2FA setup.');
    }
  };

  const handleSendVerificationMail = async () => {
    const user = getAuth().currentUser;
    if (!user) return;
    try {
      await sendEmailVerification(user);
      setVerificationMailSent(true);
    } catch (err: any) {
      setMfaSetupError(err?.message || 'Could not send the verification mail.');
    }
  };

  const handleVerifyMfaSetup = async () => {
    setMfaSetupError('');
    setIsVerifyingMfa(true);
    try {
      const auth = getAuth();
      const user = auth.currentUser;
      if (!user || !totpSecret) throw new Error('The setup has expired. Close this dialog and start again.');
      // Enrolment happens against Firebase Auth; the code proves the app holds the secret.
      await multiFactor(user).enroll(TotpMultiFactorGenerator.assertionForEnrollment(totpSecret, mfaVerifyCode), 'Authenticator app');
      // The server takes note — and checks with Firebase Auth that the factor is there.
      const token = await user.getIdToken(true);
      const res = await fetch('/api/mfa/enrolled', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'The factor was enrolled, but the server could not record it. Reload and check the status.');
      }
      setTotpSecret(null);
      setMfaSetupStep(3);
    } catch (err: any) {
      console.error(err);
      const code = err?.code || '';
      setMfaSetupError(
        code === 'auth/invalid-verification-code'
          ? 'That code is not valid. Enter the current 6-digit code from your authenticator app.'
          : code === 'auth/requires-recent-login'
            ? 'For your security, sign out and sign in again, then start the setup.'
            : err?.message || 'Error validating code.',
      );
    } finally {
      setIsVerifyingMfa(false);
    }
  };

  // The over-strict state: the profile requires a factor Firebase Auth does not
  // have (a removal whose second write failed, or the retired application-level
  // TOTP). The server clears it without a code, because there is no factor to
  // remove, but only for a recent sign-in.
  const [strandedError, setStrandedError] = useState('');
  const [isClearingStranded, setIsClearingStranded] = useState(false);
  const handleTurnOffStranded = async () => {
    setStrandedError('');
    setIsClearingStranded(true);
    try {
      const currentUser = getAuth().currentUser;
      if (!currentUser) throw new Error('No user found.');
      const token = await currentUser.getIdToken(true);
      const res = await fetch('/api/mfa/disable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          res.status === 403
            ? 'For your security, sign out and sign in again, then turn it off.'
            : errData.error || 'Could not turn off two-factor authentication.',
        );
      }
    } catch (error: unknown) {
      setStrandedError(error instanceof Error ? error.message : 'Could not turn off two-factor authentication.');
    } finally {
      setIsClearingStranded(false);
    }
  };

  const closeMfaDisable = () => {
    setShowMfaDisable(false);
    setDisablePassword('');
    setMfaDisableCode('');
    setMfaDisableError('');
  };

  const handleDisableMfa = async () => {
    // The message box's binding button cannot be disabled the way the old
    // "Confirm Disable" was, so the same three conditions refuse here: a
    // removal already running, a code that is not six digits, and — for a
    // password account — no password.
    if (isDisablingMfa) return;
    if (mfaDisableCode.length !== 6) {
      setMfaDisableError('Enter the current 6-digit code from your authenticator app.');
      return;
    }
    if (profile?.authMethod === 'password' && !disablePassword) {
      setMfaDisableError('Enter your account password to confirm.');
      return;
    }
    setMfaDisableError('');
    setIsDisablingMfa(true);
    try {
      const auth = getAuth();
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('No user found.');

      // A fresh sign-in with the factor: the server accepts the removal only
      // from a token that is recent and carries the second factor.
      await reauthenticateWithFactor(currentUser, disablePassword, mfaDisableCode);
      const token = await currentUser.getIdToken(true);
      const res = await fetch('/api/mfa/disable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to disable 2FA.');
      }
      setShowMfaDisable(false);
      setDisablePassword('');
      setMfaDisableCode('');
    } catch (error: any) {
      console.error('Disable 2FA error:', error?.code || error?.message);
      const code = error?.code || '';
      setMfaDisableError(
        code === 'auth/wrong-password' || code === 'auth/invalid-credential'
          ? 'Incorrect password.'
          : code === 'auth/invalid-verification-code'
            ? 'That code is not valid. Enter the current 6-digit code from your authenticator app.'
            : error?.message || 'Failed to disable 2FA.',
      );
    } finally {
      setIsDisablingMfa(false);
    }
  };

  // Sync state with profile once loaded  // Sync state with profile once loaded
  useEffect(() => {
    if (profile) {
      setFirstName(profile.firstName || '');
      setLastName(profile.lastName || '');
      // Off unless saved as on (D.8, Sonny 30.09.2026): on desktop the header
      // carries the assistant, so the floating button is an opt-in. A stored
      // `true` keeps it.
      setDesktopChatbotEnabled(profile.desktopChatbotEnabled === true);

      // F-03: Load S4 metadata (non-secret) — password is write-only
      if (profile.s4Meta?.configured) {
        setS4Url(profile.s4Meta.url || '');
        setS4Username(profile.s4Meta.username || '');
        setS4AuthType((profile.s4Meta.authType as any) || 'basic');
        setS4TokenUrl(profile.s4Meta.tokenUrl || '');
        // Password/BTP-JSON are NOT loaded back (write-only).
        // UI placeholder will show "•••••• (stored)" when configured.
        setS4Password('');
      }
    }
  }, [profile]);

  // Redirect to dashboard if profile doesn't exist
  // Not during or after an erasure: the server removes the profile before the
  // sign-out, so it is gone on purpose then, and the erasure itself goes on to
  // the start page.
  useEffect(() => {
    if (!loading && !profile && !accountErased && !isDeletingAccount) {
      router.push('/dashboard');
    }
  }, [profile, loading, router, accountErased, isDeletingAccount]);

  if (loading) return (
    <Page>
      <span role="status" className="sr-only">Loading profile settings...</span>
      <Placeholder heights={[330]} />
      <Placeholder heights={[260, 260]} />
    </Page>
  );

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdating(true);
    try {
      await updateProfile({ firstName, lastName });
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating profile:', error);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSendTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || (profile.tier !== 'premium' && profile.tier !== 'unlimited')) return;
    
    setIsSendingTicket(true);
    setTicketStatus('idle');
    try {
      const db = getDb();
      const uid = getAuth().currentUser?.uid;
      if (!uid) throw new Error('Not signed in.');
      await createWithinCeiling(db, 'support_tickets', uid, {
        userId: uid,
        subject,
        message,
        status: 'open',
        createdAt: serverTimestamp(),
      });
      setTicketStatus('success');
      setSubject('');
      setMessage('');
    } catch (error) {
      setTicketStatus('error');
      handleFirestoreError(error, OperationType.WRITE, 'support_tickets');
    } finally {
      setIsSendingTicket(false);
    }
  };

  const toggleEditing = () => {
    setIsEditing(!isEditing);
    setFirstName(profile?.firstName || '');
    setLastName(profile?.lastName || '');
  };

  /**
   * The one system preference, saved as it is flipped (DESIGN.md §2.7). `theme` is deliberately not written: the switch
   * is gone (roadmap 1.6) and an existing value on the account is left exactly as it is. The same holds for
   * `backupEnabled` and `landingPageDefault`, which no part of the product ever read.
   */
  const handleAssistantButton = async (on: boolean) => {
    if (!profile || isSavingPrefs) return;
    setPrefsError('');
    setDesktopChatbotEnabled(on);
    setIsSavingPrefs(true);
    try {
      await updateProfile({ desktopChatbotEnabled: on });
      // A side action that finished: a toast (DESIGN.md §2.6), which removes itself.
      setPrefsSaved(true);
    } catch (error) {
      setDesktopChatbotEnabled(!on);
      setPrefsError('The setting was not saved. Try again.');
      console.error('Error saving system preferences:', error);
    } finally {
      setIsSavingPrefs(false);
    }
  };

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !isPilotTier || !geminiKey.trim()) return;
    if (addendumRequired(keyProvider) && !addendumAccepted) return;
    setKeyError('');
    setIsSavingKey(true);
    try {
      const auth = getAuth();
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/secrets/gemini', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          apiKey: geminiKey.trim(),
          provider: keyProvider,
          // The acceptance in the language version the reader ticked (E26), sent only for an Anthropic key.
          ...(addendumRequired(keyProvider) ? { addendum: { version: BYOK_ADDENDUM_VERSION, language: addendumLanguage, accepted: addendumAccepted } } : {}),
        }),
      });

      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({ error: 'Failed to save key.' }));
        throw new Error(errorBody.error || 'Failed to save key.');
      }

      setKeySaved(true);
      setGeminiKey('');
      setAddendumAccepted(false);
      void keyAvailability.refresh();
      // The profile now names the saved provider; the choice follows it again.
      setChosenProvider(null);
      setValidationStatus('idle'); // Reset test connection banner after saving
      setTimeout(() => setKeySaved(false), 3000);
    } catch (error) {
      console.error(error);
      setKeyError(error instanceof Error ? error.message : 'Failed to save API key.');
    } finally {
      setIsSavingKey(false);
    }
  };

  const handleTestConnection = async () => {
    const enteredKey = geminiKey.trim();
    const hasSavedKey = profile?.byokConfigured;
    if (!enteredKey && !hasSavedKey) {
      setValidationStatus('error');
      setValidationError(`Please enter or save a ${PROVIDER_LABEL[keyProvider]} API key first.`);
      return;
    }

    setIsValidatingKey(true);
    setValidationStatus('idle');
    setValidationError('');

    try {
      const auth = getAuth();
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/secrets/gemini/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(enteredKey ? { apiKey: enteredKey, provider: keyProvider } : {}),
      });

      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({ error: 'Connection test failed.' }));
        throw new Error(errorBody.error || 'Connection test failed.');
      }

      const tested = (await res.json().catch(() => ({}))) as { provider?: unknown };
      // A passed test of the stored key makes it count (3.0.21); the profile follows.
      void keyAvailability.refresh();
      setTestedProvider(tested.provider === 'anthropic' ? 'anthropic' : 'gemini');
      setValidationStatus('success');
    } catch (error) {
      console.error('Own key connectivity test failed:', error);
      setValidationStatus('error');
      setValidationError(error instanceof Error ? error.message : 'Invalid API key or network error.');
    } finally {
      setIsValidatingKey(false);
    }
  };

  // 3.0.21 (owner decision B6) — "Automatic steps on my key", per stored key.
  const handleAutoSteps = async (on: boolean) => {
    setKeyError('');
    setAutoStepsBusy(true);
    try {
      const token = await getAuth().currentUser?.getIdToken();
      const res = await fetch('/api/secrets/gemini/auto-steps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ on }),
      });
      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({ error: 'The switch could not be saved.' }));
        throw new Error(errorBody.error || 'The switch could not be saved.');
      }
      void keyAvailability.refresh();
    } catch (error) {
      setKeyError(error instanceof Error ? error.message : 'The switch could not be saved.');
    } finally {
      setAutoStepsBusy(false);
    }
  };

  // Runs only from the message box's binding button — the box is the
  // confirmation `window.confirm` used to be.
  const handleDeleteKey = async () => {
    setConfirmDeleteKey(false);
    setKeyError('');
    setIsDeletingKey(true);
    try {
      const auth = getAuth();
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/secrets/gemini', {
        method: 'DELETE',
        headers: {
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({ error: 'Failed to delete key.' }));
        throw new Error(errorBody.error || 'Failed to delete key.');
      }

      setGeminiKey('');
      setValidationStatus('idle');
    } catch (error) {
      console.error('Error removing API Key:', error);
      setKeyError(error instanceof Error ? error.message : 'Failed to delete API key.');
    } finally {
      setIsDeletingKey(false);
    }
  };

  const handleRequestByot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!byotMotivation.trim()) {
      setByotStatus('error');
      setByotError('Please enter a brief motivation or use-case for S/4HANA connection.');
      return;
    }

    setIsRequestingByot(true);
    setByotStatus('idle');
    setByotError('');

    try {
      const auth = getAuth();
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('No authenticated user found.');

      // The backend route records the request and notifies the administrator.
      const token = await getAuth().currentUser?.getIdToken();
      const res = await fetch('/api/request-tenant-access', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          uid: currentUser.uid,
          email: profile.email,
          name: `${profile.firstName} ${profile.lastName}`,
          motivation: byotMotivation.trim(),
        }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to submit tenant integration request.');
      }

      // The route records the request document itself —
      // before it mails the administrator, so the mailed links always have a
      // request to act on, and a repeat request is not refused by the rules.

      setByotStatus('success');
      setByotMotivation('');
    } catch (error: any) {
      console.error('BYOT permission request failed:', error);
      setByotStatus('error');
      setByotError(error.message || 'Failed to request tenant access. Please try again.');
    } finally {
      setIsRequestingByot(false);
    }
  };

  const handleBtpJsonChange = (val: string) => {
    setBtpDestinationJson(val);
    try {
      const parsed = JSON.parse(val);
      if (parsed.URL) {
        setS4Url(parsed.URL);
      }
      if (parsed.Authentication === 'BasicAuthentication' && parsed.User) {
        setS4Username(parsed.User);
      }
    } catch(e) {}
  };

  const saveS4Config = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSavingConfig(true);
    try {
      // F-03: Save via encrypted server-side route (not plaintext Firestore)
      const token = await getAuth().currentUser?.getIdToken();
      const res = await fetch('/api/s4-credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          url: s4Url,
          username: s4Username,
          password: s4Password,
          authType: s4AuthType,
          tokenUrl: s4AuthType === 'oauth2' ? s4TokenUrl : '',
          btpDestinationJson: s4AuthType === 'btp_destination' ? btpDestinationJson : '',
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Save failed');
      setS4Password(''); // Password should never stay in client state
      // The strip takes its colour from connectionStatus; a save says nothing
      // about the connection, so it must not inherit a previous test's verdict.
      setConnectionStatus('disconnected');
      setConnectionMessage("Configuration saved securely (encrypted).");
      setTimeout(() => setConnectionMessage(""), 3000);
    } catch (err: any) {
      console.error("Failed to save S/4 config:", err);
      setConnectionStatus('failed');
      setConnectionMessage(err.message || "Failed to save configuration.");
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleTestS4Connection = async () => {
    setTestingConnection(true);
    setConnectionStatus('disconnected');
    setConnectionMessage('');

    if (!s4Url) {
      setConnectionStatus('failed');
      setConnectionMessage('Connection failed: S/4HANA URL is empty.');
      setTestingConnection(false);
      return;
    }

    if (!s4Url.startsWith('https://')) {
      setConnectionStatus('failed');
      setConnectionMessage('Connection failed: URL must use secure HTTPS protocol.');
      setTestingConnection(false);
      return;
    }

    try {
      const token = await getAuth().currentUser?.getIdToken();
      const res = await fetch('/api/test-s4-connection', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          url: s4Url,
          username: s4Username,
          password: s4Password,
          authType: s4AuthType,
          tokenUrl: s4AuthType === 'oauth2' ? s4TokenUrl : undefined,
          btpDestinationJson: s4AuthType === 'btp_destination' ? btpDestinationJson : undefined,
        }),
      });

      const data = await res.json();

      if (data.status === 'connected') {
        setConnectionStatus('connected');
        setConnectionMessage(data.message);
      } else {
        setConnectionStatus('failed');
        setConnectionMessage(data.message || 'Connection failed. Verify the URL and credentials.');
      }
    } catch (error: any) {
      console.error('S/4HANA connection test error:', error);
      setConnectionStatus('failed');
      setConnectionMessage('Network error: Unable to reach the connection test service. Please try again.');
    } finally {
      setTestingConnection(false);
    }
  };

  // GDPR Account Deletion

  const openDeleteAccount = () => {
    setDeleteEmail('');
    setDeleteMfaCode('');
    setDeletePassword('');
    setDeleteEmailError('');
    setDeleteCodeError('');
    setDeletePasswordError('');
    setDeleteError('');
    setShowDeleteAccount(true);
  };

  const cancelDeleteAccount = () => {
    setShowDeleteAccount(false);
    setDeleteMfaCode('');
    setDeletePassword('');
  };

  /**
   * GDPR erasure. The binding button of the message box starts it; before any
   * call the typed address must match the profile, and with a second factor
   * the authenticator code (and for a password account the password) must be
   * there — the same refusals the three browser prompts made, now said at the
   * field instead of in an `alert`. Then, unchanged: a fresh sign-in with the
   * factor, a fresh token, `/api/account/delete`, sign-out.
   */
  const handleDeleteAccount = async () => {
    if (isDeletingAccount) return;
    setDeleteEmailError('');
    setDeleteCodeError('');
    setDeletePasswordError('');
    setDeleteError('');

    if (!deleteEmail || deleteEmail.trim().toLowerCase() !== profile?.email.toLowerCase()) {
      setDeleteEmailError('The entered address does not match your profile. Enter the e-mail address of this account.');
      return;
    }
    // With a second factor enrolled, the deletion needs a sign-in that just
    // ran the factor: the server checks recency and the factor on the token.
    const mfaCode = deleteMfaCode.replace(/\s+/g, '');
    if (profile?.mfaEnabled && !mfaCode) {
      setDeleteCodeError('The authenticator code is required. Enter the 6-digit code from your authenticator app.');
      return;
    }
    if (profile?.mfaEnabled && profile?.authMethod === 'password' && !deletePassword) {
      setDeletePasswordError('Enter your password to confirm.');
      return;
    }

    setShowDeleteAccount(false);
    setIsDeletingAccount(true);
    try {
      const auth = getAuth();
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error("No authenticated user found.");

      if (profile?.mfaEnabled) {
        const pw = profile?.authMethod === 'password' ? deletePassword : '';
        await reauthenticateWithFactor(currentUser, pw, mfaCode);
      }

      const token = await currentUser.getIdToken(true);

      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to erase account.');
      }

      // Set before the sign-out, so the empty profile it leaves behind is not
      // read as "no profile" and sent to the dashboard instead of the start page.
      setAccountErased(true);
      await auth.signOut();
      // The browser `alert` that confirmed the erasure here is gone with the
      // other native dialogs and not replaced on this page: from the moment the
      // server removes the profile, the app shell lays its sign-up card
      // (components/UserOnboarding.tsx, z-[100]) over anything this page could
      // show. The start page is where the old alert led as well.
      router.push('/');
    } catch (error: any) {
      console.error("GDPR Account Erasure failed:", error);
      if (error.message?.includes('recent login') || error.message?.includes('requires-recent-login')) {
        setDeleteError("Security restriction: Deleting your account requires a recent login. Please sign out, sign back in, and try deleting your account again.");
      } else {
        setDeleteError("GDPR erasure failed or is incomplete: " + (error.message || error));
      }
    } finally {
      setDeleteMfaCode('');
      setDeletePassword('');
      setIsDeletingAccount(false);
    }
  };

  // C13 — the withdrawal path (Terms section 13; A6 of 3.0.21).

  const openWithdrawal = () => {
    setWithdrawMfaCode('');
    setWithdrawPassword('');
    setWithdrawCodeError('');
    setWithdrawPasswordError('');
    setWithdrawError('');
    setShowWithdrawal(true);
  };

  const cancelWithdrawal = () => {
    setShowWithdrawal(false);
    setWithdrawMfaCode('');
    setWithdrawPassword('');
  };

  /**
   * The declaration. The form shows name, account address and contract and
   * asks nothing else — with a second factor enrolled, the code (and for a
   * password account the password) the server's step-up needs, because the
   * path ends in the deletion. `/api/account/withdraw` records the
   * declaration, sends the receipt, records that, and then deletes the account.
   */
  const handleWithdraw = async () => {
    if (isWithdrawing) return;
    setWithdrawCodeError('');
    setWithdrawPasswordError('');
    setWithdrawError('');

    const mfaCode = withdrawMfaCode.replace(/\s+/g, '');
    if (profile?.mfaEnabled && !mfaCode) {
      setWithdrawCodeError('The authenticator code is required. Enter the 6-digit code from your authenticator app.');
      return;
    }
    if (profile?.mfaEnabled && profile?.authMethod === 'password' && !withdrawPassword) {
      setWithdrawPasswordError('Enter your password to confirm.');
      return;
    }

    setShowWithdrawal(false);
    setIsWithdrawing(true);
    try {
      const auth = getAuth();
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('No authenticated user found.');

      if (profile?.mfaEnabled) {
        const pw = profile?.authMethod === 'password' ? withdrawPassword : '';
        await reauthenticateWithFactor(currentUser, pw, mfaCode);
      }

      const token = await currentUser.getIdToken(true);
      const res = await fetch('/api/account/withdraw', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'The withdrawal could not be completed.');
      }
      // B8: effective and blocked, the receipt could not go out yet — it is queued and the
      // deletion follows it. The person reads that, and is never asked to try again.
      const answer = (await res.json().catch(() => ({}))) as { receiptPending?: unknown; receivedAt?: unknown };
      if (answer.receiptPending === true) {
        setWithdrawReceivedAt(typeof answer.receivedAt === 'string' ? answer.receivedAt : new Date().toISOString());
        return;
      }

      // As after the erasure: set before the sign-out, so the empty profile is
      // not read as "no profile" and sent to the dashboard.
      setAccountErased(true);
      await auth.signOut();
      router.push('/');
    } catch (error: unknown) {
      const e = error as { code?: unknown; name?: unknown; message?: unknown } | null;
      console.error('Withdrawal failed:', e?.code || e?.name || 'error');
      setWithdrawError(typeof e?.message === 'string' && e.message ? e.message : 'The withdrawal could not be completed.');
    } finally {
      setWithdrawMfaCode('');
      setWithdrawPassword('');
      setIsWithdrawing(false);
    }
  };

  const getTierInfo = (tier: string = 'pilot', hasCustomKey: boolean = false) => {
    const ownKeyName = `your own ${PROVIDER_LABEL[savedProvider ?? 'gemini']} key`;
    if (hasCustomKey && (tier === 'pilot' || tier === 'pilot_byok')) {
      return {
        label: `Free Community Edition, with ${ownKeyName}`,
        text: `${ownKeyName[0].toUpperCase()}${ownKeyName.slice(1)} is in use, so there is no limit on analysis runs.`,
      };
    }

    switch (tier) {
      case 'pilot_byok': return { label: `Free Community Edition, with ${ownKeyName}`, text: `${ownKeyName[0].toUpperCase()}${ownKeyName.slice(1)} is in use — no limit on analysis runs, every feature, always free.` };
      default: return { label: 'Free Community Edition', text: `Every feature, with ${profile?.transformationsLimit ?? COMMUNITY_QUOTA_FALLBACK} free analysis runs.${isPilotTier ? ' Add your own model key below for unlimited runs.' : ''}` };
    }
  };

  const tierInfo = getTierInfo(profile?.tier, !!profile?.byokConfigured);
  // B8: a withdrawal received in this visit, or one the profile says is effective with its receipt pending.
  const profileWithdrawal = (profile as { withdrawal?: { state?: unknown; receivedAt?: unknown } } | null)?.withdrawal;
  const pendingWithdrawalAt =
    withdrawReceivedAt ??
    (profileWithdrawal?.state === 'receipt-pending' && typeof profileWithdrawal.receivedAt === 'string' ? profileWithdrawal.receivedAt : null);

  const strength = getPasswordStrength(newPassword);
  // A section that is not on the page has no chip (ADR-139 (3)).
  const settingsAnchors = [
    { target: PROFILE_ID, label: 'Profile' },
    { target: SIGN_IN_SECURITY_ID, label: 'Sign-in security' },
    { target: AI_MODEL_ID, label: 'AI model' },
    ...(isPilotTier ? [{ target: SAP_SYSTEM_ID, label: 'SAP test system' }] : []),
    { target: PREFS_ID, label: 'Mail and assistant' },
    { target: END_ID, label: 'End or delete' },
  ];
  // The quota's one name and one way of counting, like the header (roadmap 3.0.21 (2)).
  const runsLeft = runsLeftLabel(profile);
  // On only when Firebase knows a factor; until it has answered, the page says that it is checking.
  const twoFactorChecking = !!profile?.mfaEnabled && enrolledFactorCount === null;
  const twoFactorOn = !!profile?.mfaEnabled && (enrolledFactorCount ?? 0) > 0;
  const mayConnect = !!(profile?.s4TenantAccessAllowed || profile?.isAdmin);
  const modelName = PROVIDER_LABEL[keyAvailability.provider ?? PLATFORM_PROVIDER];
  const validUntil = profile?.accessUntil ? ` Valid until ${formatTextDate(profile.accessUntil.toDate())}.` : '';
  const infoMail = <WordLink external href="mailto:info@clean-core.io">info@clean-core.io</WordLink>;

  return (
    <>
    {/* Profile settings in the look of 3.9.3 (DESIGN.md §2.13). "Profile settings" is the name the privacy policy and
        the account mails point readers to. The way back is the crumb of the shell. */}
    <Page data-settings-page="">
      <Opening
        eyebrow="Your account"
        title="Profile settings"
        lead="Your profile, sign-in security, the AI model and your SAP test system. Changes here apply to your account only."
        actions={
          <>
            {!twoFactorOn && !twoFactorChecking ? (
              <UiButton variant="primary" icon={<Smartphone size={18} aria-hidden={true} />} jump={SIGN_IN_SECURITY_ID}>
                Protect the sign-in
              </UiButton>
            ) : null}
            {isPilotTier && !profile?.byokConfigured ? (
              <UiButton variant="secondary" icon={<Key size={18} aria-hidden={true} />} jump={OWN_KEY_ID}>
                Use your own model key
              </UiButton>
            ) : null}
          </>
        }
        factsTitle="At a glance"
        linked
        facts={[
          { icon: <User size={20} aria-hidden={true} />, title: `${profile?.firstName ?? ''} ${profile?.lastName ?? ''}`.trim() || 'Your name', text: profile?.email ?? '' },
          {
            icon: twoFactorOn ? <LockKeyhole size={20} aria-hidden={true} /> : <LockKeyholeOpen size={20} aria-hidden={true} />,
            title: twoFactorChecking ? 'Checking two-factor authentication' : twoFactorOn ? 'Two-factor authentication is on' : profile?.mfaEnabled ? 'Set your authenticator up again' : 'Two-factor authentication is off',
            text: twoFactorChecking ? 'The sign-in service is asked for your authenticator.' : twoFactorOn ? 'Every sign-in asks for your authenticator code.' : 'A code from your phone makes the sign-in safer.',
          },
          { icon: <Gauge size={20} aria-hidden={true} />, title: runsLeft === 'Unlimited' ? 'Unlimited analysis runs' : runsLeft, text: `${tierInfo.label}. ${tierInfo.text}${validUntil}`, data: { 'data-settings-quota': '' } },
          {
            icon: <PencilLine size={20} aria-hidden={true} />,
            title: keyAvailability.keySource === 'byok' ? 'AI steps run on your key' : keyAvailability.keySource === 'community' ? 'AI steps run on our key' : 'AI steps',
            text: `${keyAvailability.keySource ? `${modelName}. ` : ''}Findings, route and score never use a model.`,
          },
        ]}
      />

      <AnchorChips label="Sections of Profile settings" name="settings-anchor" items={settingsAnchors} />

      <Section id={PROFILE_ID} title="Profile" sub="The name others see when you invite them.">
        <Card pad>
          {isEditing ? (
            <form onSubmit={handleUpdateProfile}>
              <FieldGrid>
                {/* The same bounds sign-up holds (firestore.rules, isValidUserCreate). */}
                <TextField label="First name" value={firstName} onChange={setFirstName} autoComplete="given-name" required maxLength={100} />
                <TextField label="Last name" value={lastName} onChange={setLastName} autoComplete="family-name" required maxLength={100} />
              </FieldGrid>
              <Actions>
                <UiButton type="submit" variant="primary" busy={isUpdating}>
                  {isUpdating ? 'Saving...' : 'Save name'}
                </UiButton>
                <UiButton onClick={toggleEditing}>Cancel</UiButton>
              </Actions>
            </form>
          ) : (
            <>
              <KeyValues
                items={[
                  { label: 'Name', value: `${profile?.firstName ?? ''} ${profile?.lastName ?? ''}` },
                  { label: 'E-mail address', value: profile?.email },
                ]}
              />
              <ChipButton icon={<Edit2 size={16} aria-hidden={true} />} onClick={toggleEditing}>
                Edit name
              </ChipButton>
            </>
          )}
        </Card>
      </Section>

      <Section id={SIGN_IN_SECURITY_ID} title="Sign-in security" sub="Ask for a code from an authenticator app at every sign-in, and change your password.">
        <Columns of={2}>
          <FormCard
            title="Two-factor authentication"
            pill={
              <Pill tone={twoFactorOn ? 'proven' : profile?.mfaEnabled && !twoFactorChecking ? 'warning' : 'neutral'}>
                {twoFactorChecking ? 'Checking' : twoFactorOn ? 'On' : profile?.mfaEnabled ? 'Set up again' : 'Off'}
              </Pill>
            }
            foot={
              profile?.mfaEnabled && enrolledFactorCount === 0 ? (
                <>
                  <UiButton variant="primary" onClick={handleStartMfaSetup} icon={<ShieldCheck size={18} aria-hidden={true} />}>
                    Set up the authenticator again
                  </UiButton>
                  <UiButton onClick={handleTurnOffStranded} busy={isClearingStranded}>
                    {isClearingStranded ? 'Turning off...' : 'Turn off two-factor authentication'}
                  </UiButton>
                </>
              ) : profile?.mfaEnabled ? (
                <UiButton variant="danger" onClick={() => setShowMfaDisable(true)}>
                  Turn off two-factor authentication
                </UiButton>
              ) : (
                <UiButton variant="primary" onClick={handleStartMfaSetup}>
                  Set up two-factor authentication
                </UiButton>
              )
            }
          >
            <p>After your password, the sign-in asks for a 6-digit code from the authenticator app on your phone.</p>
            {profile?.mfaEnabled && enrolledFactorCount === 0 ? (
              <Strip tone="warning" title="Your authenticator needs to be set up again">
                The authenticator you set up earlier no longer signs you in. Set it up again — it takes a minute — and the account is protected at sign-in itself, before any session exists.
              </Strip>
            ) : profile?.mfaEnabled ? (
              <Strip tone="success" title="Two-factor authentication is on">
                Every sign-in asks for your authenticator code — before any session exists.
              </Strip>
            ) : (
              <Hint>Any standard authenticator app works, for example Google Authenticator, 1Password or Authy. It costs nothing and works offline.</Hint>
            )}
            <Hint>
              There are no backup codes. If you lose the authenticator, write to {infoMail} from your account address; an administrator removes the factor after confirming with you, and you set it up again here.
            </Hint>
            {strandedError ? <Strip tone="error" announce>{strandedError}</Strip> : null}
            {mfaStartError ? <Strip tone="error" announce>{mfaStartError}</Strip> : null}
          </FormCard>

          <FormCard
            title="Password"
            foot={
              profile?.authMethod === 'password' ? (
                <UiButton
                  type="submit"
                  form="settings-password"
                  busy={isChangingPassword}
                  disabled={!currentPassword || !newPassword || !confirmNewPassword || newPassword !== confirmNewPassword}
                >
                  {isChangingPassword ? 'Changing...' : 'Change password'}
                </UiButton>
              ) : null
            }
          >
            {profile?.authMethod !== 'password' ? (
              <Strip title="You sign in with Google">Your password is managed by Google, not here. Change or reset it in your Google account.</Strip>
            ) : (
              <form onSubmit={handleChangePassword} id="settings-password">
                <TextField
                  label="Current password"
                  value={currentPassword}
                  onChange={setCurrentPassword}
                  required
                  autoComplete="current-password"
                  reveal={{ shown: showCurrentPw, onToggle: () => setShowCurrentPw(!showCurrentPw), label: 'Show current password' }}
                />
                {enrolledFactorCount !== null && enrolledFactorCount > 0 ? (
                  <TextField
                    label="Code from your authenticator app"
                    required
                    value={pwChangeMfaCode}
                    onChange={(value) => setPwChangeMfaCode(value.replace(/[^0-9]/g, ''))}
                    maxLength={6}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="123456"
                    mono
                  />
                ) : null}
                <TextField
                  label="New password"
                  value={newPassword}
                  onChange={setNewPassword}
                  required
                  autoComplete="new-password"
                  reveal={{ shown: showNewPw, onToggle: () => setShowNewPw(!showNewPw), label: 'Show new password' }}
                />
                {newPassword ? <Strength label="Strength" score={strength.score} word={strength.label} tone={strength.state === 'error' ? 'error' : strength.state === 'warning' ? 'warning' : 'success'} /> : null}
                <TextField
                  label="Repeat the new password"
                  type={showNewPw ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={setConfirmNewPassword}
                  required
                  autoComplete="new-password"
                  error={confirmNewPassword && newPassword !== confirmNewPassword ? 'Passwords do not match. Type the new password again.' : undefined}
                  hint={confirmNewPassword && newPassword === confirmNewPassword ? 'Passwords match' : undefined}
                />
                {pwChangeStatus === 'success' ? <Strip tone="success" announce>Your password has been changed.</Strip> : null}
                {pwChangeStatus === 'error' ? <Strip tone="error" announce>{pwChangeError || 'Error updating password.'}</Strip> : null}
              </form>
            )}
          </FormCard>
        </Columns>
      </Section>

      {/* ADR-139 (4): one section for the AI model — the key that pays and the steps that may call it. */}
      <Section
        id={AI_MODEL_ID}
        title="AI model"
        sub="Which key pays for the AI steps, and which steps may call the model. The findings, the extensibility route and the Clean Core Score never use a model."
      >
        {isPilotTier ? (
          <SplitCard
            id={OWN_KEY_ID}
            side={
              <>
                <CardTitle>Before you store it</CardTitle>
                <OwnKeyNotices provider={keyProvider} />
                {profile?.byokConfigured && savedProvider ? (
                  <OwnKeyAutoSteps
                    provider={savedProvider}
                    checked={profile.byokAutoSteps === true}
                    tested={ownKeyTested}
                    busy={autoStepsBusy}
                    onChange={(on) => void handleAutoSteps(on)}
                  />
                ) : null}
              </>
            }
          >
            <CardTitle>
              Your own model key (BYOK){' '}
              <Pill tone={profile?.byokConfigured ? (ownKeyTested ? 'proven' : 'warning') : 'neutral'}>
                {profile?.byokConfigured ? (savedProvider ? `${PROVIDER_LABEL[savedProvider]} key saved` : 'Key saved') : 'Not used'}
              </Pill>
            </CardTitle>
            <Body>
              With your own model key, the limit of {profile?.transformationsLimit ?? COMMUNITY_QUOTA_FALLBACK} free analysis runs no longer applies, and every model call of this account runs on your key and your contract with that provider. The key is stored encrypted on our server and used only there; it never reaches your browser again.
            </Body>

            <form onSubmit={handleSaveKey}>
              <FieldGap>
                <OwnKeyProviderChoice
                  value={keyProvider}
                  savedProvider={profile?.byokConfigured ? savedProvider : null}
                  onChange={(p) => {
                    setChosenProvider(p);
                    if (validationStatus !== 'idle') setValidationStatus('idle');
                  }}
                  disabled={isSavingKey || isDeletingKey}
                />
              </FieldGap>
              <FieldGap>
                <TextField
                  label={`${PROVIDER_LABEL[keyProvider]} API key`}
                  value={geminiKey}
                  onChange={(value) => {
                    setGeminiKey(value);
                    if (validationStatus !== 'idle') setValidationStatus('idle');
                  }}
                  hint={
                    profile?.byokConfigured
                      ? savedProvider && savedProvider !== keyProvider
                        ? `A ${PROVIDER_LABEL[savedProvider]} key is saved. Saving this ${PROVIDER_LABEL[keyProvider]} key replaces it.`
                        : 'A key is saved. Enter a new one to replace it.'
                      : undefined
                  }
                  placeholder={profile?.byokConfigured && savedProvider === keyProvider ? (profile.byokLast4 ? "••••••••••••" + profile.byokLast4 : "••••••••••••••••••••••••••••••••") : KEY_PLACEHOLDER[keyProvider]}
                  autoComplete="off"
                  mono
                  reveal={{ shown: showKey, onToggle: () => setShowKey(!showKey), label: 'Show API key' }}
                />
              </FieldGap>

              {addendumRequired(keyProvider) && geminiKey.trim() ? (
                <ByokAddendumAcceptance
                  checked={addendumAccepted}
                  language={addendumLanguage}
                  onChange={setAddendumAccepted}
                  onLanguage={setAddendumLanguage}
                  disabled={isSavingKey}
                />
              ) : null}

              {keyAvailability.suspendedProvider ? <OwnKeyProviderSuspended provider={keyAvailability.suspendedProvider} notice={keyAvailability.suspendedNotice} /> : null}
              {profile?.byokConfigured && !ownKeyTested ? <OwnKeyUntested /> : null}

              {validationStatus === 'success' ? (
                <Strip tone="success" title="The key works" announce>
                  {PROVIDER_LABEL[testedProvider]} accepted the key. It is ready to use.
                </Strip>
              ) : null}
              {validationStatus === 'error' ? (
                <Strip tone="error" title="The key test failed" announce>
                  {validationError || 'The API key did not pass authentication. Please check your credentials.'}
                </Strip>
              ) : null}
              {keyError ? <Strip tone="error" announce>{keyError}</Strip> : null}

              <Actions>
                <UiButton
                  type="submit"
                  variant="primary"
                  busy={isSavingKey}
                  disabled={!geminiKey.trim() || (addendumRequired(keyProvider) && !addendumAccepted)}
                  icon={keySaved ? <CheckCircle2 size={18} aria-hidden={true} /> : undefined}
                >
                  {isSavingKey ? 'Saving the key...' : keySaved ? 'Key saved' : 'Save the key'}
                </UiButton>
                <UiButton onClick={handleTestConnection} busy={isValidatingKey} disabled={!geminiKey.trim() && !profile?.byokConfigured}>
                  {isValidatingKey ? 'Testing the key...' : 'Test the key'}
                </UiButton>
                {profile?.byokConfigured ? (
                  <UiButton variant="danger" onClick={() => setConfirmDeleteKey(true)} busy={isDeletingKey} icon={<Trash2 size={18} aria-hidden={true} />}>
                    {savedProvider === 'anthropic' ? 'Delete key and end agreement' : 'Remove the key'}
                  </UiButton>
                ) : null}
              </Actions>
              {/* Said before the request rather than as a 403 after it: the own-key routes require an enrolled factor
                  (lib/mfa-gate.ts, byokRequiresEnrolment). */}
              <Hint>
                Saving, testing or removing your own key needs two-factor authentication on this account —{' '}
                <WordLink external href={`#${SIGN_IN_SECURITY_ID}`} data-own-key-mfa-link="">
                  set it up under Sign-in security
                </WordLink>{' '}
                first.
              </Hint>
            </form>
          </SplitCard>
        ) : null}
        {/* Roadmap 1.2 — the model stages, one switch each. Next to the key it spends, because the two questions are
            asked together. */}
        <ModelStagesCard />
      </Section>

      {isPilotTier ? (
        <Section
          id={SAP_SYSTEM_ID}
          title="Your SAP test system"
          sub="Connect a non-productive S/4HANA Cloud or on-premise system to the Testing stage, to check the connection and read OData metadata. Running the generated tests against that system stays locked until the isolated test runner has passed its review."
        >
          {mayConnect ? null : (
            <Columns of={2}>
              <FormCard title="How it works">
                <StepList
                  items={[
                    <React.Fragment key="1"><b>Request access</b> with the form below.</React.Fragment>,
                    <React.Fragment key="2"><b>Provide an HTTPS address</b> of your S/4HANA sandbox or test system.</React.Fragment>,
                    <React.Fragment key="3"><b>Enter the sign-in details</b> once access is granted (user name and password, or OAuth 2.0).</React.Fragment>,
                    <React.Fragment key="4"><b>Check the connection</b>: the handshake and the OData metadata of one service, never a record.</React.Fragment>,
                  ]}
                />
              </FormCard>
              <FormCard title="How your system is protected">
                <PointList
                  items={[
                    { key: 'stored', icon: <LockKeyhole size={18} aria-hidden={true} />, text: <><b>Encrypted when stored:</b> passwords and tokens travel over HTTPS to the server, which encrypts them with AES-256-GCM in a server-only store. They are never returned to the browser.</> },
                    { key: 'productive', icon: <Ban size={18} aria-hidden={true} />, text: <><b>No production systems:</b> production interfaces (<code>*-api.s4hana.ondemand.com</code>) are blocked.</> },
                    { key: 'server', icon: <Server size={18} aria-hidden={true} />, text: <><b>Only the server calls your system:</b> your browser never talks to it. Each call goes through a checked HTTPS request that reaches non-production hosts only.</> },
                  ]}
                />
              </FormCard>
            </Columns>
          )}

          <Strip tone="warning" title="No warranty">
            This is the free Community Edition, provided without warranty, guarantee or liability. Never use productive ERP data or real passwords.
          </Strip>

          {mayConnect ? (
            <Card pad>
              <CardTitle>
                Connection <Pill tone="proven">Access granted</Pill>
              </CardTitle>
              <form onSubmit={saveS4Config}>
                <FieldGap>
                  <FieldGrid>
                    <TextField
                      label="System address (HTTPS URL)"
                      type="url"
                      required
                      value={s4Url}
                      onChange={setS4Url}
                      placeholder="https://my300120-api.s4hana.cloud.sap"
                      hint={<>Must start with <b>https://</b>. Production systems are blocked.</>}
                    />
                    <SelectField
                      showLabel
                      label="Sign-in method"
                      value={s4AuthType}
                      onChange={setS4AuthType}
                      options={[
                        { value: 'basic', label: 'User name and password' },
                        { value: 'oauth2', label: 'OAuth 2.0 client credentials' },
                        { value: 'sap_hub', label: 'SAP Accelerator Hub sandbox key' },
                        { value: 'btp_destination', label: 'SAP Destination service (JSON)' },
                      ]}
                    />

                    {s4AuthType === 'oauth2' ? (
                      <WideField>
                        <TextField
                          label="OAuth 2.0 token URL"
                          type="url"
                          required
                          value={s4TokenUrl}
                          onChange={setS4TokenUrl}
                          placeholder="https://mysubaccount.authentication.eu10.hana.ondemand.com/oauth/token"
                          hint={<>The XSUAA or IAS token endpoint of your SAP BTP subaccount, used for <b>grant_type=client_credentials</b>.</>}
                        />
                      </WideField>
                    ) : null}

                    {s4AuthType === 'btp_destination' ? (
                      <WideField>
                        <TextArea
                          label="SAP Destination service (JSON)"
                          required
                          mono
                          rows={8}
                          value={btpDestinationJson}
                          onChange={handleBtpJsonChange}
                          hint={<>Paste the full JSON export from the destination service in the SAP BTP cockpit. Supports <b>BasicAuthentication</b>, <b>OAuth2ClientCredentials</b> and <b>PrincipalPropagation</b>.</>}
                          placeholder={BTP_PLACEHOLDER}
                        />
                      </WideField>
                    ) : null}

                    {s4AuthType !== 'sap_hub' && s4AuthType !== 'btp_destination' ? (
                      <>
                        <TextField
                          label={s4AuthType === 'oauth2' ? 'Client ID' : 'User name'}
                          required
                          value={s4Username}
                          onChange={setS4Username}
                          placeholder={s4AuthType === 'oauth2' ? 'sb-clone-xxxx...' : 'CC_INTEGRATOR'}
                        />
                        <TextField
                          label={s4AuthType === 'oauth2' ? 'Client secret' : 'Password'}
                          required
                          value={s4Password}
                          onChange={setS4Password}
                          reveal={{ shown: showS4Password, onToggle: () => setShowS4Password(!showS4Password), label: 'Show password' }}
                        />
                      </>
                    ) : null}
                  </FieldGrid>
                </FieldGap>

                {connectionMessage ? (
                  <Strip tone={connectionStatus === 'connected' ? 'success' : connectionStatus === 'failed' ? 'error' : 'info'}>{connectionMessage}</Strip>
                ) : null}

                <Actions>
                  <UiButton type="submit" variant="primary" busy={isSavingConfig}>
                    {isSavingConfig ? 'Saving...' : 'Save the connection'}
                  </UiButton>
                  <UiButton onClick={handleTestS4Connection} busy={testingConnection} disabled={!s4Url}>
                    {testingConnection ? 'Testing the connection...' : 'Test the connection'}
                  </UiButton>
                  <WordLink href="/knowledge" label="Setup guide in the Knowledge Hub: sign-in methods step by step">
                    Setup guide
                  </WordLink>
                  {/* Outside a project the assistant answers product and SAP questions, which is what this card is about. */}
                  <TextButton onClick={() => window.dispatchEvent(new CustomEvent('open-chatbot'))}>Ask the assistant</TextButton>
                </Actions>
                <FieldGap data-connection-check-scope="">
                  <Hint>
                    The test sends one request for the OData service description ($metadata, schema only). It checks that the system is reachable, that the sign-in is accepted and that the service exists and is authorised. It reads no record.
                  </Hint>
                </FieldGap>
              </form>
            </Card>
          ) : profile?.s4TenantAccessRequested ? (
            <Strip title="Request in review">An administrator is reviewing your request for access. This usually takes less than 24 hours.</Strip>
          ) : (
            <Card pad>
              <form onSubmit={handleRequestByot}>
                <TextArea
                  label="What do you want to use the connection for?"
                  required
                  rows={3}
                  value={byotMotivation}
                  onChange={setByotMotivation}
                  placeholder="E.g., connecting our non-productive SAP S/4HANA Cloud Public Edition sandbox to validate OData interfaces..."
                />
                {byotStatus === 'success' ? <Strip tone="success" announce>Your request has been sent.</Strip> : null}
                {byotStatus === 'error' ? <Strip tone="error" announce>{byotError || 'Error submitting request. Please try again.'}</Strip> : null}
                <Actions>
                  <UiButton type="submit" variant="primary" busy={isRequestingByot} disabled={!byotMotivation.trim()}>
                    {isRequestingByot ? 'Sending...' : 'Request access'}
                  </UiButton>
                </Actions>
                {/* Said here, before the request, rather than as a 403 after approval: the enrolment requirement is
                    enforced by every S/4 route (lib/firebase-admin.ts, assertS4TenantAccess). */}
                <Hint>
                  A connection needs two-factor authentication on this account. Set it up under Sign-in security before you use one — the S/4 endpoints refuse an account without an authenticator.
                </Hint>
              </form>
            </Card>
          )}
        </Section>
      ) : null}

      <Section id={PREFS_ID} title="Mail and assistant" sub="Two small switches, saved as soon as you flip them.">
        {/* Owner decision 30.09.2026: community mail only with consent, switched on here and written by the server.
            System Preferences below it: the one setting that acts. Default landing view, automated backup and the theme
            went because nothing in the product read them; the fields stay on old accounts untouched (no migration).
            What the switch does, and nothing more: only a saved `true` removes `sm:hidden` from the floating toggle in
            `components/GlossaryChatbot.tsx`. The assistant itself stays, and so does the button in the header. */}
        <CommunityMailCard
          consent={profile?.communityMail}
          more={[
            {
              key: 'assistant',
              title: 'Assistant button',
              text: 'Show the floating assistant button on a computer screen too. The assistant is always in the header. On a phone the floating button is the way in and stays.',
              control: <Switch label="Show the floating assistant button on a computer screen too" checked={desktopChatbotEnabled} onChange={(on) => void handleAssistantButton(on)} disabled={isSavingPrefs} data-assistant-button-switch="" />,
              note: prefsError ? <FieldError>{prefsError}</FieldError> : null,
            },
          ]}
        />
        <CcToast open={prefsSaved} onDismiss={dismissPrefsSaved}>
          Setting saved
        </CcToast>
      </Section>

      {/* ADR-139 (6): ending the account last, apart from the rest. The card title "Danger Zone" stays: the privacy
          policy and the account mails send readers to it. */}
      <Section id={END_ID} title="End or delete your account" sub="Two separate ways out. Each opens its own form and asks you to confirm; neither can be undone.">
        <Columns of={2}>
          {/* C13 — the voluntary withdrawal / termination function (Terms section 13; A6 of 3.0.21): its own card and its
              own form, not the deletion beside it, so it reads as a withdrawal throughout. */}
          <FormCard
            id={END_CONTRACT_ID}
            title={END_CONTRACT_LABEL}
            data-settings-end-contract=""
            foot={
              pendingWithdrawalAt || isWithdrawing ? null : (
                <>
                  <UiButton onClick={openWithdrawal} data-settings-end-contract-button="">
                    {END_CONTRACT_LABEL}
                  </UiButton>
                  <Hint>
                    <span lang="de">{END_CONTRACT_LABEL_DE}</span>
                  </Hint>
                </>
              )
            }
          >
            {pendingWithdrawalAt ? (
              <Strip announce data-settings-withdrawal-pending="">
                <p>{withdrawalReceiptPendingMessage(pendingWithdrawalAt, 'en')}</p>
                <p lang="de">{withdrawalReceiptPendingMessage(pendingWithdrawalAt, 'de')}</p>
              </Strip>
            ) : isWithdrawing ? (
              <Strip icon={<Loader2 className="motion-safe:animate-spin" size={24} aria-hidden={true} />} title="Receiving your withdrawal...">
                We send the receipt to your e-mail address, then delete your account.
              </Strip>
            ) : (
              <>
                {withdrawError ? <Strip tone="error" announce>{withdrawError}</Strip> : null}
                <p>{CONSENT_TEXTS.withdrawal.settingsLead.en}</p>
                <Hint>
                  <span lang="de">{CONSENT_TEXTS.withdrawal.settingsLead.de}</span>
                </Hint>
              </>
            )}
          </FormCard>
          {/* Danger Zone — the name the privacy policy and the account mails
              send readers to ("Settings → Danger Zone"). */}
          <FormCard
            title="Danger Zone"
            danger
            foot={
              isDeletingAccount ? null : (
                <UiButton variant="danger" onClick={openDeleteAccount} icon={<Trash2 size={18} aria-hidden={true} />}>
                  Delete my account
                </UiButton>
              )
            }
          >
            <p>
              Delete your account for good (GDPR Art. 17, right to erasure). This cannot be undone. Your sign-in and the live database entries — uploaded ABAP source files, solution designs, generated code and test cases — are deleted at once. The security audit record of administrative actions on your account and of the actions you took yourself is kept for 24 months from each action, with a keyed hash in place of your account identifier and no address of your account; copies in encrypted backups age out within 30 days; the privacy policy lists what else deletion does not reach.
            </p>
            {isDeletingAccount ? (
              <Strip tone="warning" icon={<Loader2 className="motion-safe:animate-spin" size={24} aria-hidden={true} />} title="Deleting your account and data...">
                Your projects, uploaded source code, access requests, settings and sign-in are being removed from our database.
              </Strip>
            ) : null}
            {deleteError && !isDeletingAccount ? <Strip tone="error" announce>{deleteError}</Strip> : null}
          </FormCard>
        </Columns>
      </Section>

      <Closing
        title="Legal and privacy"
        text={
          <>
            Clean-Core.io is a free community edition, provided without warranty. The findings, the route and the Clean Core Score come from a deterministic engine that reads your code; no model is involved in them. A language model (Google Gemini, or Anthropic Claude when your own key is a Claude key) writes only drafts on top of that evidence: the analysis narrative, business names for the process, the solution design, the code proposal, the documentation and the test suite. A draft can be wrong — code that does not compile, a statement the code does not support — so review a draft before you rely on it.
          </>
        }
        actions={
          <>
            <UiButton variant="secondary" href="/impressum">Legal notice</UiButton>
            <UiButton variant="secondary" href="/datenschutz">Privacy policy</UiButton>
            <UiButton variant="secondary" href="/terms">Terms of service</UiButton>
          </>
        }
      />
      <FootNotes items={[<React.Fragment key="mail">Questions about your account? Write to {infoMail}.</React.Fragment>]} />
    </Page>

      {/* 2FA setup — a dialog that asks for input (DESIGN.md §2.6, §2.7).
          Escape and the close button end it like "Later" does; the dimmed
          page does not, so a stray click cannot drop a half-typed code. */}
      <CcDialog
        open={showMfaSetup}
        title={
          mfaSetupStep === 1
            ? '1. Add the account to your authenticator'
            : mfaSetupStep === 2
              ? '2. Enter the code'
              : '3. Two-factor authentication is active'
        }
        onClose={() => setShowMfaSetup(false)}
        onSubmit={
          mfaSetupStep === 2
            ? () => {
                if (!isVerifyingMfa && mfaVerifyCode.length === 6) handleVerifyMfaSetup();
              }
            : undefined
        }
        actions={
          // No secret means the setup never began (an unverified address): there
          // is nothing to add, so no step forward either.
          mfaSetupStep === 1 && !totpSecret ? (
            <CcButton variant="ghost" onClick={() => setShowMfaSetup(false)}>
              Close
            </CcButton>
          ) : mfaSetupStep === 1 ? (
            <CcButton variant="primary" onClick={() => setMfaSetupStep(2)} icon={<ArrowRight size={16} aria-hidden={true} />}>
              I have added it
            </CcButton>
          ) : mfaSetupStep === 2 ? (
            <>
              <CcButton variant="ghost" onClick={() => setMfaSetupStep(1)}>
                Back
              </CcButton>
              <CcButton
                type="submit"
                variant="primary"
                busy={isVerifyingMfa}
                disabled={mfaVerifyCode.length !== 6}
                icon={<ArrowRight size={16} aria-hidden={true} />}
              >
                {isVerifyingMfa ? 'Checking the code...' : 'Turn on'}
              </CcButton>
            </>
          ) : (
            <>
              <CcButton variant="ghost" onClick={() => setShowMfaSetup(false)}>
                Later
              </CcButton>
              <CcButton
                variant="primary"
                icon={<ArrowRight size={16} aria-hidden={true} />}
                // Back to the own key after the new sign-in, the step two-factor was turned on for (roadmap 3.0.21 (3)).
                onClick={async () => { setShowMfaSetup(false); await signOut(getAuth()); router.push(signInLinkFor(isPilotTier ? OWN_KEY_HREF : '/settings')); }}
              >
                Sign out and sign in again
              </CcButton>
            </>
          )
        }
      >
        <div className="space-y-4">
          {/* Where in the three steps the reader is; the title says it in words. */}
          <div className="flex items-center gap-2" aria-hidden={true}>
            {[1, 2, 3].map((step) => (
              <div
                key={step}
                className={cn('h-1 flex-1 rounded-full', mfaSetupStep >= step ? 'bg-cc-brand-strong' : 'bg-cc-line')}
              />
            ))}
          </div>

          {mfaSetupStep === 1 ? (
            <>
              {mfaSetupError && (
                <CcMessageStrip
                  state="warning"
                  actions={
                    !totpSecret ? (
                      <CcButton variant="secondary" onClick={handleSendVerificationMail} disabled={verificationMailSent}>
                        {verificationMailSent ? 'Verification mail sent — check your inbox' : 'Send the verification mail'}
                      </CcButton>
                    ) : undefined
                  }
                >
                  {mfaSetupError}
                </CcMessageStrip>
              )}
              {totpSecret ? (
              <>
              <p className="m-0 text-cc-ink-muted">
                Open your authenticator app (Google Authenticator, Authy, 1Password, …). On this
                device the button below hands it the account directly; otherwise type the setup
                key.
              </p>

              {/*
                There used to be a QR code here. It was a hand-drawn SVG named
                `MockQrCode` that ignored the `value` prop entirely and always
                rendered the same pattern, under a heading that told people to
                scan it. Scanning it enrolled nothing, so the documented primary
                path into two-factor authentication did not work at all — only
                typing the secret did.
                A real QR needs a vetted encoder, and adding a dependency here
                means regenerating the lockfile, which on this project is its own
                hazard (see CLAUDE.md). Until that is a deliberate decision, the
                honest options are the ones below: the otpauth:// URI the server
                already generates, and the key.
              */}
              <CcLinkButton href={qrCodeUrl} variant="secondary" icon={<ShieldCheck size={16} aria-hidden={true} />}>
                Open in authenticator app
              </CcLinkButton>

              <div className="space-y-2 rounded-cc-row border border-cc-line bg-cc-surface-muted p-3 text-center">
                <span className="block text-[12px] font-semibold text-cc-ink-muted">Secret Setup Key</span>
                <span className="block select-all font-cc-mono text-[15px] font-bold tracking-wider text-cc-ink uppercase">{tempMfaSecret}</span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <CcButton variant="ghost" onClick={() => copyMfa('secret', tempMfaSecret)} icon={<Copy size={16} aria-hidden={true} />}>
                    Copy setup key
                  </CcButton>
                  {/* The link above opens an app that may not be installed,
                      and on a desktop usually is not. The URI in writing is
                      the way through for everyone else. */}
                  <CcButton variant="ghost" onClick={() => copyMfa('link', qrCodeUrl)} icon={<Copy size={16} aria-hidden={true} />}>
                    Copy setup link
                  </CcButton>
                </div>
                <p role="status" aria-live="polite" className="m-0 min-h-4 text-[12px] font-semibold">
                  {mfaCopied === 'secret' && <span className="text-cc-success">Setup key copied.</span>}
                  {mfaCopied === 'link' && <span className="text-cc-success">Setup link copied.</span>}
                  {mfaCopied === 'failed-secret' && (
                    <span className="text-cc-warning" data-mfa-copy-failed="secret">
                      Your browser did not allow the copy. Select the key above and copy it by hand.
                    </span>
                  )}
                  {mfaCopied === 'failed-link' && (
                    <span className="text-cc-warning" data-mfa-copy-failed="link">
                      Your browser did not allow the copy of the setup link. Select the key above and copy it by hand instead — it sets up the same account.
                    </span>
                  )}
                </p>
              </div>
              </>
              ) : null}
            </>
          ) : mfaSetupStep === 2 ? (
            <>
              <p className="m-0 text-cc-ink-muted">
                Enter the 6-digit code your authenticator app shows for Clean-Core.io:
              </p>
              <SettingsInput
                label="6-digit code from your authenticator app"
                required
                value={mfaVerifyCode}
                onChange={(value) => setMfaVerifyCode(value.replace(/\s+/g, ''))}
                maxLength={6}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="e.g. 123456"
                mono
                autoFocus
                valueState={mfaSetupError ? 'error' : undefined}
                message={mfaSetupError || undefined}
              />
            </>
          ) : (
            <>
              <div className="flex size-10 items-center justify-center rounded-cc-row border border-cc-success-border bg-cc-success-bg">
                <ShieldCheck size={20} className="text-cc-success" aria-hidden={true} />
              </div>
              <p className="m-0 text-cc-ink-muted">
                From now on Firebase asks for the code from your authenticator app at every sign-in — before any session exists. Your current session was created without it, so sign in again to continue working with a fully verified session.
              </p>
              <div className="rounded-cc-row border border-cc-line bg-cc-surface-muted p-3 text-[13px] text-cc-ink-muted">
                There are no backup codes. If you lose the authenticator, write to info@clean-core.io from your account address; an administrator removes the factor after confirming with you.
              </div>
            </>
          )}
        </div>
      </CcDialog>

      {/* 2FA removal — a confirmation before something that lowers the
          account's security: a message box, its binding button `dark`
          (DESIGN.md §1.5, §2.6). The password and the code are asked for in
          it exactly as before, and handleDisableMfa refuses without them. */}
      <CcMessageBox
        open={showMfaDisable}
        title="Turn off two-factor authentication?"
        confirmLabel={isDisablingMfa ? 'Turning off...' : 'Turn it off'}
        onConfirm={handleDisableMfa}
        onCancel={closeMfaDisable}
      >
        <div className="space-y-4">
          <p className="m-0">
            Without it, your password alone signs in to this account. {profile?.authMethod === 'password' ? 'Enter your password and a current code to confirm.' : 'Enter a current code to confirm.'}
          </p>
          {profile?.authMethod === 'password' && (
            <SettingsInput
              label="Your account password"
              type="password"
              required
              value={disablePassword}
              onChange={setDisablePassword}
              autoComplete="current-password"
            />
          )}
          <SettingsInput
            label="Code from your authenticator app"
            required
            value={mfaDisableCode}
            onChange={(value) => setMfaDisableCode(value.replace(/[^0-9]/g, ''))}
            maxLength={6}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            mono
          />
          {mfaDisableError && (
            <CcMessageStrip state="error" announce>
              {mfaDisableError}
            </CcMessageStrip>
          )}
        </div>
      </CcMessageBox>

      {/* Removing the own key: the confirmation `window.confirm` used to ask. */}
      <CcMessageBox
        open={confirmDeleteKey}
        title={savedProvider === 'anthropic' ? 'Delete your Anthropic key and end the agreement?' : `Remove your ${savedProvider ? PROVIDER_LABEL[savedProvider] : 'own'} API key?`}
        confirmLabel={savedProvider === 'anthropic' ? 'Delete key and end agreement' : 'Remove API key'}
        onConfirm={handleDeleteKey}
        onCancel={() => setConfirmDeleteKey(false)}
      >
        {savedProvider === 'anthropic' ? 'This ends the Additional Agreement on Own Model Keys; no call goes to Anthropic after it, and you get a confirmation by e-mail. ' : null}
        The key is deleted from our server, and you are back to the {profile?.transformationsLimit ?? COMMUNITY_QUOTA_FALLBACK} free analysis runs.
      </CcMessageBox>

      {/* GDPR erasure — the three browser prompts as the fields of one
          message box. Nothing is called until the address matches and, with
          a second factor, the code (and the password) are there. */}
      <CcMessageBox
        open={showDeleteAccount}
        title="Permanently delete your account?"
        confirmLabel="Delete account permanently"
        onConfirm={handleDeleteAccount}
        onCancel={cancelDeleteAccount}
      >
        <div className="space-y-4">
          <p className="m-0">
            This deletes your account, your projects with their uploaded source code, and your saved keys from the
            live systems (GDPR Art. 17). Type your e-mail address to confirm. The security audit record (24 months, pseudonymised),
            encrypted backups (up to 30 days) and content blocked after a report (until its period ends) outlive the deletion.
          </p>
          <SettingsInput
            label="Your account e-mail address"
            required
            value={deleteEmail}
            onChange={setDeleteEmail}
            autoComplete="off"
            valueState={deleteEmailError ? 'error' : undefined}
            message={deleteEmailError || undefined}
          />
          {profile?.mfaEnabled && (
            <>
              <p className="m-0">
                To confirm it is you, enter the 6-digit code from your authenticator app.
              </p>
              <SettingsInput
                label="Code from your authenticator app"
                required
                value={deleteMfaCode}
                onChange={setDeleteMfaCode}
                inputMode="numeric"
                autoComplete="one-time-code"
                mono
                valueState={deleteCodeError ? 'error' : undefined}
                message={deleteCodeError || undefined}
              />
              {profile?.authMethod === 'password' && (
                <SettingsInput
                  label="Enter your password to confirm"
                  type="password"
                  required
                  value={deletePassword}
                  onChange={setDeletePassword}
                  autoComplete="current-password"
                  valueState={deletePasswordError ? 'error' : undefined}
                  message={deletePasswordError || undefined}
                />
              )}
            </>
          )}
        </div>
      </CcMessageBox>

      {/* C13 — the withdrawal form (Terms section 13; A6 of 3.0.21). It shows
          the declaration, the name, the account address and the contract for
          the person to check; the binding button says what it does:
          "Confirm withdrawal · Widerruf bestätigen". */}
      <CcMessageBox
        open={showWithdrawal}
        title={`${CONSENT_TEXTS.withdrawal.formTitle.en} · ${CONSENT_TEXTS.withdrawal.formTitle.de}`}
        confirmLabel={END_CONTRACT_CONFIRM_LABEL}
        cancelLabel={`${CONSENT_TEXTS.withdrawal.cancel.en} · ${CONSENT_TEXTS.withdrawal.cancel.de}`}
        onConfirm={handleWithdraw}
        onCancel={cancelWithdrawal}
      >
        {/* Scrolls inside the box on a short screen, so the button below stays reachable. */}
        <div className="max-h-[60vh] space-y-4 overflow-y-auto" data-withdrawal-form="">
          <p className="m-0">
            {CONSENT_TEXTS.withdrawal.formLead.en}{' '}
            <span lang="de" className="text-cc-ink-muted">{CONSENT_TEXTS.withdrawal.formLead.de}</span>
          </p>
          <dl className={cn(INSET, 'm-0 grid gap-3')}>
            <div>
              <dt className="cc-text-meta text-cc-ink-muted">{CONSENT_TEXTS.withdrawal.formDeclaration.en} · <span lang="de">{CONSENT_TEXTS.withdrawal.formDeclaration.de}</span></dt>
              <dd className="m-0 mt-1 text-cc-ink" data-withdrawal-declaration="">{quotedDeclaration('en')}</dd>
              <dd lang="de" className="m-0 mt-1 text-cc-ink-muted">{quotedDeclaration('de')}</dd>
            </div>
            <div>
              <dt className="cc-text-meta text-cc-ink-muted">{CONSENT_TEXTS.withdrawal.formName.en} · <span lang="de">{CONSENT_TEXTS.withdrawal.formName.de}</span></dt>
              <dd className="m-0 mt-1 text-cc-ink" data-withdrawal-name="">{`${profile?.firstName ?? ''} ${profile?.lastName ?? ''}`.trim() || '–'}</dd>
            </div>
            <div>
              <dt className="cc-text-meta text-cc-ink-muted">{CONSENT_TEXTS.withdrawal.formEmail.en} · <span lang="de">{CONSENT_TEXTS.withdrawal.formEmail.de}</span></dt>
              <dd className="m-0 mt-1 break-all text-cc-ink" data-withdrawal-email="">{profile?.email}</dd>
            </div>
            <div>
              <dt className="cc-text-meta text-cc-ink-muted">{CONSENT_TEXTS.withdrawal.formContract.en} · <span lang="de">{CONSENT_TEXTS.withdrawal.formContract.de}</span></dt>
              <dd className="m-0 mt-1 text-cc-ink" data-withdrawal-contract="">{CONSENT_TEXTS.withdrawal.contract.en}</dd>
              <dd lang="de" className="m-0 mt-1 text-cc-ink-muted">{CONSENT_TEXTS.withdrawal.contract.de}</dd>
            </div>
          </dl>
          <p className="m-0">{CONSENT_TEXTS.withdrawal.formEffect.en}</p>
          <p lang="de" className="m-0 text-cc-ink-muted">{CONSENT_TEXTS.withdrawal.formEffect.de}</p>
          {profile?.mfaEnabled && (
            <>
              <p className="m-0">
                To confirm it is you, enter the 6-digit code from your authenticator app.
              </p>
              <SettingsInput
                label="Code from your authenticator app"
                required
                value={withdrawMfaCode}
                onChange={setWithdrawMfaCode}
                inputMode="numeric"
                autoComplete="one-time-code"
                mono
                valueState={withdrawCodeError ? 'error' : undefined}
                message={withdrawCodeError || undefined}
              />
              {profile?.authMethod === 'password' && (
                <SettingsInput
                  label="Enter your password to confirm"
                  type="password"
                  required
                  value={withdrawPassword}
                  onChange={setWithdrawPassword}
                  autoComplete="current-password"
                  valueState={withdrawPasswordError ? 'error' : undefined}
                  message={withdrawPasswordError || undefined}
                />
              )}
            </>
          )}
        </div>
      </CcMessageBox>
    </>
  );
}
