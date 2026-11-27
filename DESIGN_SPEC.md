# DocuMind AI — UI/UX Design Specification

## Product direction

DocuMind AI is a focused document research workspace. Its interface should make the uploaded PDF, the user’s question, and the evidence behind an answer easy to inspect at the same time. The supplied images are visual references for the four-action entry area and the three-column document workspace; text, branding, and controls shown inside those images are examples, not product requirements.

The visual tone is professional, calm, and editorial. Use clear typography, fine borders, practical density, and restrained yellow highlights. Avoid generic AI landing-page styling, purple/lavender, neon colours, decorative gradients, glass effects, oversized rounded cards, and non-functional controls or animations.

## Colour and visual system

| Role | Colour | Use |
| --- | --- | --- |
| Primary navy | `#14233F` | Brand elements, primary buttons, document controls, active states |
| Deep navy | `#0D172A` | Sidebar and dark navigation surfaces |
| Golden yellow | `#D9A928` | Small emphasis, selected evidence marker, active icon detail |
| White | `#FFFFFF` | Main surfaces, chat and document canvas |
| Off-white | `#F3F5F8` | App background, secondary panels, separators behind content |
| Slate | `#334155` | Body text, labels, icons, subdued controls |

Use white text on deep navy controls and dark slate text on white or off-white surfaces. Yellow is a restrained active/evidence accent and should not carry essential meaning by itself. Error and success states may use conventional accessible red and green alongside explicit labels, without changing the core palette.

Use a legible sans-serif UI font, consistent heading hierarchy, compact labels, and comfortable line-height for answer text. Prefer 1px neutral borders and small corner radii. Keep shadows subtle and limited to floating menus or dialogs.

## Application workspace

### Global shell

Use a full-height, light workspace with three coordinated regions:

1. **Left navigation sidebar** — fixed-width navy navigation rail or compact navy panel, approximately 240–280 px when expanded. Include the DocuMind AI mark and wordmark, primary navigation, conversation history, and document list. Provide a clearly labelled collapse control on narrow screens.
2. **Central PDF viewer** — flexible white/off-white canvas showing the active PDF page. Keep page navigation and zoom controls in a compact toolbar. Display the current page and total page count, with previous/next controls and a page number field where practical. Highlight cited passages in the document with a restrained yellow marker and a visible page label.
3. **Right AI chat panel** — approximately 360–420 px on desktop. Show the current conversation, answer mode, messages, evidence citations, and question composer. Keep answer text readable and citations adjacent to the claims they support.

Use thin dividers between regions rather than large cards. On tablet, allow the sidebar to collapse and the chat panel to become a drawer. On mobile, show one main surface at a time with labelled navigation to switch between documents and chat; do not squeeze all three columns into a narrow viewport.

### Sidebar contents

- Brand mark: a simple document outline with a magnifying glass, optionally a small open-book shape. Use navy and white as the base, with one small golden detail. Keep the icon clear at favicon and sidebar sizes.
- Navigation: **Workspace**, **Conversations**, and **Documents**. Use text labels with simple line icons; indicate the active item with a navy/white contrast treatment and a narrow golden accent.
- Conversation search and a **New conversation** action.
- Conversation list grouped by recent time. Show a calm empty state when there are no conversations.
- Document list with filename, processing status, and an active-document state. Avoid displaying fake sample documents as if they were uploaded.

### Central PDF viewer

- Toolbar: filename, page count, previous/next page, page number, and zoom controls.
- Main canvas: rendered page with enough surrounding whitespace for reading. Keep the PDF itself visually dominant.
- Citation navigation: selecting a source citation moves to its page and briefly outlines or highlights the cited passage when location data is available. If only a page citation is available, navigate to that page and label it without inventing a precise highlight.
- Empty state: a clear upload/select-document prompt and a short explanation of accepted PDF input.
- Loading state: page skeleton or progress label that does not imitate document content.
- Error state: explain whether the PDF could not be opened or processed and provide a retry/remove action when available.

### AI chat and evidence

- Header includes a concise assistant label and a mode selector for **Document Only**, **General Knowledge**, and **Adaptive**.
- Separate assistant and user turns with clear labels and spacing. Avoid decorative avatars as the only speaker indicator.
- Present answers as readable paragraphs and lists. Add inline source chips such as **p. 4** that open the cited page. An evidence section may list passage snippets with page numbers, but excerpts must come from actual retrieved document text.
- Clearly label the answer basis: **From your document**, **General knowledge**, or **Document and general knowledge**. For general-knowledge content, do not imply it came from the uploaded PDF. For document-based claims without adequate support, state that the document does not provide enough evidence.
- Question composer stays at the bottom of the panel, with an accessible text field and a send button. Disable submission while the request is in progress and show a small, labelled progress indicator. Do not show an activity timeline until it reflects real backend events.
- Error state: explain that the answer could not be generated, preserve the user’s question, and provide a retry action when possible.

## Entry actions

When no question has been asked in the active conversation, show a clean prompt area and four suggested actions, matching the first reference’s compact action pattern:

- **Summarise** — request a concise summary of the selected document.
- **Extract insights** — identify important findings or claims supported by the document.
- **Find patterns** — look for repeated themes or relationships supported by passages.
- **Ask a question** — focus the question field and invite a document-specific question.

Render these as modest outlined buttons or a two-by-two grid with short labels and simple icons. All four actions must initiate the corresponding real request or focus the composer; do not show them as decorative controls if the behavior is not implemented.

## Empty, loading, and error states

- **No document selected:** explain how to add a PDF and keep document-specific actions unavailable until one is selected.
- **Processing document:** show a named status such as “Extracting pages” or “Preparing search index” only when the backend reports that operation. Show progress only if the backend can measure it.
- **No conversation yet:** display the four suggested actions and a neutral prompt to ask about the selected document.
- **No relevant evidence:** explain that the available document passages do not answer the question; offer a revised-question prompt. Do not fabricate citations.
- **Upload or extraction failure:** provide a concise cause when known, and a retry/remove option.
- **Request failure:** preserve the question, identify the failure plainly, and offer retry. Never replace an error with a fabricated answer.

## Interaction and accessibility

- Make navigation, mode selection, paging, citations, suggested actions, and the composer keyboard accessible with visible focus states.
- Give icon-only controls accessible names and keep text contrast strong against all listed surfaces.
- Use labels and text in addition to colour for active, loading, success, and error states.
- Keep the PDF viewer and chat independently scrollable on desktop so reading one does not unexpectedly move the other.
- Respect reduced-motion preferences; the interface does not depend on animation to communicate state.
- On smaller screens, retain access to page citations and mode selection without obscuring the question composer.

## Approval proposal

Adopt a three-column desktop workspace with navy conversation/document navigation, a light central PDF canvas, and a white evidence-aware chat panel. Use the document-and-magnifier mark, navy as the structural colour, and golden yellow only for active or evidence emphasis. Place the four compact suggested actions above the composer when a conversation is empty. Collapse the sidebar and turn the viewer/chat into switchable surfaces on mobile.
