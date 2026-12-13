# KiriNet — UI / UX Design Reference Library

**Design direction:** KiriNet UI v2 · Dark Liquid Glass · dark purple identity.
**Assets:** Original PNG/JPG concept boards, including the combined Kiri Island board and `09_Admin_Control_Center/`, preserved byte-for-byte. No cropping, recompression or upscaling.

## How to use this library

1. Before any UI implementation, read this index and inspect the relevant PNG boards at full resolution.
2. Use the boards as **visual references**, not as proof that a feature is implemented or technically feasible.
3. Boards may contain multiple numbered screens and cross-category references; inspect the entire board and its caption.
4. Match existing working functionality, accessibility, Android behavior, reduced-motion settings, and project architecture.
5. Keep the two-tab main navigation **Chats / Settings**. Do not add a central decorative navigation button.
6. No panther/mascot. Preserve dark purple visual identity and apply glass selectively.
7. If boards conflict, prefer the most recently approved *specific* concept for that feature; otherwise flag the conflict to the developer. Do not silently redesign.
8. Do not infer backend requirements, permissions, or completed implementation from a mockup.
9. The 10–15% Kiri Customization foundation allocation for normal development passes remains mandatory when specified in a task; record exact implementation evidence.

## Image catalog

| File | Covered screens / features |
|---|---|
| `05_Settings/01_Data_Storage_Folders_Updates_Circle_Recording.png` | Data & Storage, cached media, chat folders, KiriNet Updates, video circle recording |
| `01_Core/01_Core_Screens_And_Media_01_19.png` | Splash, auth, search, archives, new chat, chat states, message editing, media preview and upload states |
| `04_Customization/34_40_Customization_Themes_Tokens_Icons.png` | Customization center, themes, palette, Liquid Glass, bubble editor, fonts and icon packs |
| `04_Customization/40_48_Customization_Layouts_Wallpapers_Extensions.png` | Icon packs, chat layouts, navigation presets, wallpapers, widgets, presets, extensions |
| `06_Groups_Channels/49_54_Groups_Channels_World_Chat.png` | Group creation, permissions, channel creation, official Updates channel, world chat |
| `01_Core/02_Approved_Core_UI_v2_Screens.png` | Core UI v2 reference: splash, login, registration, chats, chat, settings, backgrounds, attachments, profiles, language |
| `02_Chats/01_Chats_Menus_Notifications_Profile_Composer.png` | Chat list, chat and message menus, notifications, account profile, language, composer |
| `03_Media/01_Media_Attachments_Preview_Playback_Files.png` | Attachment sheet, preview, video, video circle, audio, files, contact, location, poll and upload states |
| `03_Media/02_Hotfix_2_Media_Reactions_Reply_Interactions.png` | Circle recording/playback, fullscreen, media cache, attachment sheet, reactions, swipe, select, deletion, reply |
| `03_Media/03_Pass_4_Part_2_Video_Player_Circle_States.png` | Inline and fullscreen video players, circle controls, playback states, design tokens |
| `03_Media/04_Pass_5_Universal_Mini_Player.png` | Approved Pass #5 music, voice and circle mini-players, expanded players, queues, loading and error states |
| `03_Media/5384535443585572908.jpg` | Approved Kiri Island Functional Foundation - Compact Edition and Style Library - Compact Edition, combined board: compact/expanded audio, voice mode, future gestures, positioning, keyboard and style variants |
| `06_Groups_Channels/55_57_Folders_Invites_Chat_Notifications.png` | Chat folders, invite links and QR codes, per-chat notification settings |
| `05_Settings/58_60_Storage_Cache_Notifications.png` | Storage usage, cached media, cache controls, auto-download, notification settings |
| `05_Settings/61_64_Language_Privacy_Contacts_Devices.png` | Language, privacy, contacts, blocklist, connected devices and sessions |
| `05_Settings/65_67_Security_Accessibility_About.png` | Account security, accessibility, animations, app version and updates |
| `08_Future_Features/68_71_Calls_KiriMind_Anonymous.png` | Audio/video calls, incoming calls, AI KiriMind, anonymous mode |
| `08_Future_Features/72_77_Avatars_Stickers_Clips_Games_Map.png` | Animated avatars, stickers, clips, achievements, mini games, activity map |
| `07_Icons_Components/01_Brand_Icon_Pack_16_Categories.png` | Brand icon pack with 16 categories, states, styles, sizes and colors |
| `07_Icons_Components/02_UI_Component_Library_States_Motion.png` | Buttons, switches, checkboxes, sliders, inputs, keyboard, sheets, dialogs, snackbar, badges, transitions |
| `09_Admin_Control_Center/1e86b54e-9728-4658-b736-253775749703.jpg` | System Control: grouped configuration, feature states, focused editor, confirmation/diff, errors and success; future technical/sanction settings are not implementation permission |
| `09_Admin_Control_Center/31d34884-1ac6-4ffe-98c0-16706aaea106.jpg` | Control Center workspace/dashboard, navigation, Owner reauthentication and unavailable/error states |
| `09_Admin_Control_Center/3630250e-51cb-40b1-8430-68fd8f14d5b5.jpg` | Roles and permissions: fixed role matrix, guarded assignment, history and confirmation. Custom role creation/Owner transfer are not approved source contracts. |

## Overlap / precedence notes

- `01_Core/02_Approved_Core_UI_v2_Screens.png` and `02_Chats/01_Chats_Menus_Notifications_Profile_Composer.png` provide foundational UI v2 references; more focused boards can refine a particular screen.
- Video references appear in `03_Media/01`, `03_Media/02` and `03_Media/03`; the Pass #4 Part 2 board is the most specific reference for playback controls.
- `03_Media/04_Pass_5_Universal_Mini_Player.png` is the primary reference for persistent mini-players and their expanded views. Multiple circles represent a bounded queue, not simultaneous playback; unsupported controls are not implementation requirements.
- For Kiri Island audio presentation, the combined `03_Media/5384535443585572908.jpg` is the newer feature-specific reference. Pass #5 remains the reference for existing video circles and the full player. Style variants and future gestures on the Island board are not all part of Stage 1.
- Storage appears in the first board, the media hotfix board, and the dedicated `05_Settings/58_60` board; use the dedicated storage board for detailed storage screens.
- Chat folders and Updates appear across the mixed first board and dedicated group/channel boards.
- Icon pack boards are visual examples, not ready-to-import SVG/icon font source files.
- For Stage 8 Configuration, the two cataloged `09_Admin_Control_Center/` boards refine existing AdminChrome, not the messenger tabs. Other images in that directory remain approved references; these two entries are not an exhaustive recatalog of that folder. Source permissions and actual consumers override unsupported controls shown in concepts.
- Large boards are raster mockups. Rebuild UI with native components; do not use a screenshot as a functional screen.

## Scope and development status

These assets are **concepts**, not an implementation checklist. Features 68–77 and many customization/group features are future ideas, not approved immediate work. The source boards sometimes show functionality not present in the current app. Verify with current code and task requirements.

## Updating the library

Add a PNG to the relevant folder, update this index, and mention the new file in the next Codex task. Keep old concepts as versioned references unless explicitly superseded.
