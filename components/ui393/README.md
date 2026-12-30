# The screen kit (3.9.3)

Every tool page, the demo and the lists are built from these parts and from nothing else. The look lives in
`ui393.css`; a page never writes a `u3-*` class, a card, a heading, a button or a chip of its own. A part is missing?
Add it here as a new file and export it from `index.ts`.

    import { Opening, Section, UiButton, … } from '@/components/ui393';

## One view, two pages: product and demo

The public demo shows the real screens, not copies. So every tool is split in two:

1. **The view**, `components/<tool>/<Tool>View.tsx`: pure presentation. Plain data in by props, events out by props. No
   Firestore, no `getAuth`, no `fetch`, no hook that does one of these, no import of a module that does. Parts that need
   an account (an upload, a dialog that saves) come in as a prop of type `React.ReactNode` or as a callback.
2. **The pages**: `app/(app)/project/[projectId]/<tool>/page.tsx` loads the project and passes the data and callbacks;
   `/demo/<tool>` passes the example run, computed on the server (`lib/demo-workspace.ts`), and no callbacks.

Both build the data with the same pure function (`lib/<tool>-view.ts`), so product and demo cannot say different things.
An action that writes, signs or calls a model is a `UiButton account`: in the demo the click opens "Sign in to do this"
(`SignInToDo`, mounted by `StageFrame`), and the page does nothing for it. Reading, filtering, moving a slider, opening
lines and printing work without an account. Pattern to copy: `components/analyze/view/`.

## The shape of a page

    <StageFrame stage="delivery">
      <StageHeader opening stage="delivery" tools={…} project={project} />
      <Opening …/>                       what the page answers, one main action, 3 to 4 facts; carries the h1
      <Section title sub> … </Section>   one interactive centre piece first, then details, long ones folded
      <Closing …/>                       leads to the next tool
      <FootNotes items={[…]} />
      <SourceDialog source={code} />     once per page, for every LineChip
    </StageFrame>

`StageHeader` draws the tool bar and, on Analyze and Design, the view switch; both stay pinned. With `opening` it draws
no title and no bar at the foot, because `Opening` and `Closing` do that. Until a page is rebuilt it leaves `opening`
out and keeps the title block.

## Parts

| Part | Main props | When |
|---|---|---|
| `Opening` | `eyebrow`, `title`, `lead`, `actions`, `factsTitle`, `facts[{icon,title,text,lines}]`, `linked` | first card of every page, once |
| `Section` | `id`, `title`, `sub`, `side` | every block with a heading (`h2`) |
| `Card` | `pad`, `tone="quiet" \| "info"` | a white card; headings inside are `h3` |
| `Columns` | `of={2 \| 3}`, `aligned` | cards side by side; `aligned`: cards of four parts (pills, title, text, boxes) whose parts stand at one height |
| `TalkCards` | `items[{picture,title,text,lines,ask,askLabel}]` | statements worth a conversation; needs a picture each |
| `StepPicture`, `LimitPicture` | `nodes`, `links` / `bars` | the picture of a talking card |
| `Figures` | `items[{value,title,text,lines}]`, children `Fold` | 2 to 4 figures that matter |
| `GroupedTable` | `columns`, `widths`, `groups[{mark,markTone,title,note,rows}]`, `more` | lists of different length; one group with `title: ''` for a plain table |
| `IconRows` | `head{figure,of,title,text}`, `columns`, `rows[{icon,cells,none}]` | tasks or checks with an icon |
| `To`, `None` | children | a named successor, or none, in a table cell |
| `Pill`, `Pills` | `tone` neutral, error, warning, info, proven, draft | one-word state |
| `Tile` | `size`, `tone` | square mark before a row |
| `LineChip`, `WithLines` | `lines` (`325`, `"325-327"`, `{lineStart,lineEnd}`), `together` keeps all chips on one line | the source lines of a statement; opens `SourceDialog` |
| `SourceDialog` | `source`, `fileName` | once per page |
| `UiButton` | `variant` primary, secondary, ghost; `href`, `jump`, `onClick`, `icon`, `iconEnd`, `account`, `busy` | one `primary` per card |
| `ChipButton`, `TextButton` | `icon`, `pressed` | tool bar of a card; an underlined action |
| `Actions` | children | buttons in a row outside `Opening` and `Closing` |
| `Try`, `Slider`, `Choice`, `Results`, `Verdict` | see `Controls.tsx` | controls at the left, what they change at the right |
| `Walk` | `items[{title,text,place,state}]` | stations on one line |
| `WayBars` | `rows[{title,amount,low,high,text,badge,strong}]` | cost of the ways as ranges |
| `PlayStrip` | `items`, `active` | which of several cases this program is |
| `AskList` | `items[{title,text,who \| side,mark}]` | questions only people can answer |
| `BeforeAfter` | `code`, `after` | today's code and what replaces it |
| `Fold`, `FoldList` | `title`, `note`, `call{icon,text,show,hide}` | details one click away; with `call` a card with its own button, for a list nobody may overlook |
| `SideVerdict` | `title`, children | the answer beside controls when it is a text, not a figure |
| `PickList`, `Records` | see `Explore.tsx` | a list at the left, what was picked at the right; the same record as label and value rows |
| `CodeExplorer` | routines, source, notes, `start` (only a line somebody asked for) | the code one routine at a time, from the top, with what was found in it; one per page |
| `ScoreMoves` | `base`, points | the score and the ticks that would raise it |
| `Statements`, `MapCard` | see `Explore.tsx`; `lit`/`onLight` make a heading light the map | sentences with their lines; the frame around the process map |
| `Honest`, `Why` | `title`, `text`, `lines`, `next` / `reasons` | missing, unreadable, not possible: say it, never drop the block |
| `WayPicker`, `WayDetail` | `ways[{key,icon,title,sub,note}]`, `value`, `onPick` / `groups[{kind,title,items}]` | look at one of several ways and weigh its reasons |
| `PickRow`, `PickedBox` | `action`, children / `title`, `text`, `actions` | the one button that records a choice; what was chosen and the way back |
| `NextStations`, `CompareWays` | `items[{title,text,here}]` / `ways`, `rows`, `value`, `onPick` | what follows a choice; the same questions put to every way |
| `DefList`, `ResultStrip` | `items[{term,text,lines}]` / children | term and text inside a fold; what the answers amount to |
| `CostChart`, `YearCards`, `DriverBars` | `lines[{from,to,colour}]`, `span`, `year`, `onYear`, `mark` / `items` / `rows[{amount,part}]` | cost over the years as bands; the amounts of one year; an amount taken apart |
| `LimitTrack`, `ControlNote` | `value`, `limit` / `own` | how far a figure is from its limit; whose figure it is |
| `FigureRows`, `FigureInput` | `rows[{title,groups,note}]` / `value`, `read`, `onCommit`, `own` | exact figures to type, in rows |
| `StageStrip` | `label`, `items[{icon,title,text,done}]` | how far something is, right under `Opening` |
| `PartChain` | `parts`, `beside`, `value`, `onPick`, `cells[{title,body}]` | parts that work one after the other; the picked one explained below |
| `CodeCompare` | `list`, `title`, `mark`, `words`, `before`, `after` | old and new lines of one routine; one side at a time below 900 px |
| `Workbench` | `top`, `list`, `children`, `foot` | a list at the left, the picked thing at the right |
| `GroupedPickList` | `groups[{title,items}]`, `value`, `onPick`, `empty` | the list of a `Workbench` or `CodeCompare`, scrolls by itself |
| `Meter` | `done`, `bad`, `total`, `what` | how many of a list are done |
| `CaseCard` | `eyebrow`, `title`, `steps`, `hint`, `note` | one test case with what to enter and what has to happen |
| `FolderList`, `FolderDetail` | `items` / `files`, `facts` | the folders of a package and what is in one |
| `SectionRows` | `head`, `columns`, `widths`, `groups[{title,note,rows}]` | `IconRows` with sub-headings inside one table |
| `FoldTable` | `columns`, `widths`, `groups[{rows,more}]` | a table whose rows open |
| `Definitions`, `LineList`, `StepList` | `items` | terms with a text, plain lines, numbered steps |
| `InfoNote`, `ActionNote` | `icon`, `title` / children | a remark beside the content; the line under a button |
| `Command` | children | a line to copy |
| `AnsweredMeter`, `Questions`, `Question`, `AnswerField`, `RestHead`, `AnswerRow` | `options[{key,label,text,onPick}]`, `picked`, `effect` | numbered questions with two or three answers; without `onPick` the options are shown to read, not to choose |
| `WayTabs`, `CompareTable` | `options`, `value`, `onPick` / `heads`, `rows` | today and new side by side, one row per step |
| `LaneDiagram` | `lanes[{title,parts,ground}]`, `start` | what is built, in layers, one part explained at a time |
| `CheckList`, `GainLoss` | `groups[{title,items}]` / `gain`, `loss` | what stands before a go-ahead; what is won and what is given up |
| `SolutionCards`, `NoteRows` | `items`, `rows` | today's statement with its replacement and the open point; terms; notes with an icon |
| `Reader`, `Chapter`, `Figure`, `StepFolds`, `FoldingTable`, `SapName`, `Appendix` | see `Reader.tsx` | a document with contents, find in page and SAP names on demand |
| `FormatPicker`, `ContainsFree` | `items` / `contains`, `free` | the formats a document can be taken away in |
| `Closing`, `FootNotes` | `title`, `text`, `actions` / `items` | end of every page |
| `ViewSwitch`, `ViewGuide` | drawn by `StageHeader`; the guide by the page (`onPoint`, `onBack`, `headingRef` for a page with its own jumps) | the three views |
| `TourBar`, `TourButton` | `step`, `of`, `title`, `text`, `onLeave`, `onCopy`, `onBack`, `onNext` / `at`, `of`, `onClick` | the demo's guide at the foot of the window; the way into it. One per page, from `DemoGuide` |
| `ForReaders`, `ForItFold`, `LinkRow`, `LinkStrip`, `LevelMark`, `MarkRows`, `PublicClosing` | see `Public.tsx` | what only public pages need |

A chosen entry keeps its dark ground under the pointer: a hover rule always excludes the chosen state
(`:not([aria-current='true']):hover`), held by `tests/selected-hover-rendered.spec.ts`.

Findings are said with `findingsAtPlaces`, amounts with `showAmounts` (`lib/format.ts`), routines with `routineNamer`.

A `Fold` opens by itself when something inside it is jumped to (`jumpTo`, an address with `#id`). `showLines({…})` opens
the code dialog from an element that is not a chip.

`account` on a `UiButton` marks an action that needs an account: in the demo it keeps its place, shows a lock and opens
"Sign in to do this" (`SignInToDo`, mounted by `StageFrame`). A part of a view that is a picture on the landing page
carries `data-shot="…"`; when it changes, `npm run shots` takes the picture again (`lib/landing-shots.ts`).

### Lists, forms and account pages (`lists.css`)

| Part | Main props | When |
|---|---|---|
| `Page`, `PageTop` | children; `title`, `sub`, `actions` | a page outside the tools; `PageTop` carries the `h1` when no `Opening` does |
| `OpeningWith`, `MapFrame`, `Progress`, `Waiting` | `level`; `caption`; `steps`; `items` | an opening card with a map, a progress or what else waits at the right |
| `Placeholder` | `heights` | the page while its data loads |
| `Strip` | `tone`, `title`, `actions`, `announce` | one message; replaces the message strip on these pages |
| `CountFilter`, `FilterRow`, `Segmented`, `SearchField`, `SelectField`, `NoneFits` | see `Filters.tsx`; `showLabel` for a select in a form | counts that filter, search, order, one of two to five |
| `ProgramCards`, `ProgramTable`, `AddCard`, `Stand` | `items` | programs as tiles or as a list |
| `PlainRows` | `items[{key,name,text,side,action}]` | short rows with one action: invitations, sources |
| `SplitCard`, `FormCard`, `CardTitle`, `Body`, `Hint`, `PlainText`, `FieldGap`, `FieldGrid`, `WideField` | children, `side` | a card with fields; its explanation at the right |
| `TextField`, `TextArea`, `PickCards`, `DropField`, `Tick`, `FieldError`, `SavedNote`, `Strength` | `label`, `hint`, `error` | fields with a visible label |
| `Switch`, `SwitchLine`, `SwitchRows` | `checked`, `onChange`; `rows` | a setting saved when flipped |
| `Counts`, `KeyValues` (`lined`: one below the other), `SourceList`, `StartRows`, `PointList`, `WordList`, `LongList` | `items` | what will be read, facts, examples, points, steps |
| `MeterList` | `items` | shares of a whole with their figure |
| `AnchorChips` | `label`, `items[{target,label}]` | the sections of a long page, in reach while scrolling |
| `NamedLines`, `LineMark`, `WordLink`, `SafeNote`, `MenuButton`, `MenuPanel`, `MenuItem` | see the files | small text parts and the menu of a program |

## Rules

Accent indigo only; green for the main action and for what is proven; amber and red as a signal; selected is ink. Text
in a card is at least 13 px, a chip 11 px. Works from 390 px. No em dashes in texts, sentence case, plain words.
