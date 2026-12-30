import type { Metadata } from 'next';
import AddProgramPage from '../page';

/**
 * "Add a program" under the address the first view of My workspace, the public demo and older links use. The same page
 * as `/admin/new-project` since 3.9.3. Nothing is created by arriving here: the project is written once, when the reader
 * starts the analysis (`components/workspace/OwnCodeImport.tsx`).
 */
export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Add a program | Clean-Core.io',
  description: 'Add your ABAP program and its includes, see what is read and counted, then start the analysis.',
  robots: { index: false, follow: false },
};

export default AddProgramPage;
