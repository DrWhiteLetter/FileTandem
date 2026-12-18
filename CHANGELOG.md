# Changelog

[Änderungen auf Deutsch](https://github.com/DrWhiteLetter/FileTandem/blob/main/CHANGELOG.de.md)

## 1.0.18 – 2026-12-18

- Updated the Marketplace changelog in English and linked to the German changelog from the German guide.
- FileTandem behaves the same as in 1.0.16.

## 1.0.16 – 2026-12-17

- Stable release incorporating the pre-release changes through 1.0.15.
- Single-file conflict dialogs omit “Replace all” and “Skip”. For folders and selections with multiple items, “Skip” is available and “Replace all” appears when the destination can be replaced safely.

## 1.0.15 Beta – 2026-12-17

- FileTandem ties saved passwords and passphrases to the connection target and user. Re-enter your saved credentials the next time you connect and save them again if needed.
- The SFTP editor checks size and modification time first. If neither changes, it compares the contents at the first check after one minute.
- Downloads validate filenames and local destination paths more strictly. UNC paths and Windows device paths are rejected.
- The queue cleans up old entries and protects partial files during resume. Initial sync and SCP transfers handle interruptions more reliably.

## 1.0.13 Beta – 2026-12-17

- Completed and skipped entries disappear from the transfer list. Job confirmation clears on completion or after five seconds, whichever comes first.
- Initial sync displays its current phase and item count. Over SFTP, FileTandem checks up to six items concurrently.
- Removed the optional sports animations shown during transfers and their setting.

## 1.0.11 Beta – 2026-12-03

- Queue confirmation disappears after five seconds. Concurrent jobs remain visible while they are being prepared, and progress remains visible in the queue.

## 1.0.9 Beta – 2026-12-02

- Manual transfers show the name, preparation status and queue confirmation. You can add folders one after another while transfers are running or the destination list is refreshing.
- Remote deletion reports preparation status before removing folders and shows progress and completion for permanent deletions. The confirmed operation keeps its original paths if you switch folders.
- Deletion checks reuse metadata from the folder listing. SFTP deletes up to eight files concurrently and removes folders after their contents.

## 1.0.7 Beta – 2026-11-25

- Optional transfer animations feature football, basketball and skateboarding on a mini ramp. The random setting selects a sport each time.
- Animations are off by default. Reduced-motion mode shows a still image.

## 1.0.6 – 2026-11-23

- Promoted the 1.0.5 Beta feature set to stable after the project owner tested it successfully on 23 November 2026.
- Retained keyboard navigation by letter and resizable file panes.
- Assigned a new version number to the stable Marketplace channel so users can install it on the stable channel.

## 1.0.5 Beta – 2026-11-20

- In the active file list, type a letter or digit to jump to the next matching filename or folder. Repeated presses cycle through matches.
- Drag the divider between file panes to resize them. Double-click to restore a 50:50 split. The layout is saved and the divider supports keyboard controls.

## 1.0.4 – 2026-11-09

- Added an English Marketplace introduction, a separate German guide, a short demo and clearer first-transfer instructions.
- Improved search terms and the short description, and prepared feedback templates and test invitations.
- Reduced transfer controls to one row that adapts to the current state, with a labeled Pause or Resume button, a retry count and cleanup in the History menu. The progress bar and speed disappear when the job finishes.
- Extended the installed localization test to cover manifest text, including settings.

## 1.0.3 – 2026-11-08

- Changed the package name and extension ID to `filetandem` and `RootShellForge.filetandem` and updated installation instructions and test tools. The identity change does not automatically carry over profiles or secrets from earlier installations.
- New transfer and editor partial files use the `.filetandem-` prefix. Older partial files remain excluded from transfers.

## 1.0.2 – 2026-11-07

- Convert image and documentation links to absolute HTTPS URLs when building the Marketplace VSIX.
- Package inspection rejects relative README image links.
- Updated installation instructions to point to the published Marketplace listing. The interface and runtime behavior are unchanged.

## 1.0.1 – 2026-11-06

- Added an optional upload ownership check, off by default. It stops a file transfer if replacement would change its owner or group and reuses existing SFTP and SCP metadata queries.
- Removed the duplicate Cancel button from the transfer conflict dialog using an explicit native cancel action. Shortened the batch action to “Replace all”.

- Added README screenshots of the Commander view, transfer progress and history cleanup.

## 1.0.0 – 2026-11-06

- Save the current transfer state on immediate reload, even when a batched change notification is pending.
- First final VSIX release through the public GitHub repository.
- Documented desktop checks for Apple silicon macOS, Windows and Debian 13.7 with Xfce on ARM64. The project owner confirmed the Linux check with VS Code 1.145.0.
- Updated the README, installation guide, support information and release details. The existing extension ID and saved profiles remain compatible.
- Addressed a finding in the minimatch development dependency by overriding it to 11.0.1. Runtime dependencies are unchanged.
- The release runner checks the actual installed VS Code versions. The installed editor test uses the active interface language.

## 0.0.28 – 2026-11-05

- Remove successful transfers from history individually, or hide all finished entries after confirmation. Files and running or queued jobs remain intact. The selection applies across sessions for that profile and survives restarts.

## 0.0.27 – 2026-11-05

- Made Upload and Download larger primary actions in a separate row.
- Used filled, colored folder icons to distinguish folders from documents.
- Show progress by items processed, data transferred and speed even when the transfer list is collapsed. Results are reported separately.

## 0.0.26 – 2026-11-04

- Manual remote deletion offers a delete-without-backup action even with .bak backups enabled.

- Reuse previously read metadata when filling the queue. Folders are still checked before entry. Limit scheduling to queued jobs and combine scheduling updates.
- Transfer SFTP blocks with up to eight requests in flight per file and verify them in order. Handle short responses, cancellation and errors, and send small SSH packets without extra TCP coalescing delay.
- Send compact queue progress updates. Totals and retry actions remain available.
- Refresh directory listings after transfers only for affected destinations.
- Use a fast default for manual SFTP uploads. It checks SSH transport, source consistency and size without reading the full destination back. Optional final SHA-256 verification is available under security features and remains in use for resume, monitoring and verified editor uploads.

## 0.0.25 – 2026-11-03

- Run up to four concurrent SFTP jobs in a batch. Reuse verified channels exclusively and close them after errors, cancellation or idle periods.
- Transfer metadata and contents over the same channel and set permissions and timestamps with one request.
- Batch transfer journal and interface updates to avoid repeatedly processing the complete history in large queues.
- Retained SHA-256 verification, conflict decisions, safe publication and explicit resume.

## 0.0.24 – 2026-11-02

- Open local images directly and remote images in a temporary read-only preview. Report progress for remote images and files and combine duplicate open requests.
- Open a local file manager with two independently navigable panes. Copy files and folders in either direction using copy actions, the context menu, drag and drop, or F5.
- Local copies use the transfer queue with progress, cancellation, conflict handling and verified publication. Copying an item onto itself or into its own subfolder is blocked.
- File actions are available in both local panes, and local copies are saved in the transfer journal without an SSH profile.

## 0.0.23 – 2026-11-01

- Coordinate conflicts for parallel files in the same batch so the batch replacement decision suppresses additional prompts already waiting. Individual choices, cancellation and safe replacement checks remain available.

## 0.0.22 – 2026-10-31

- Fixed Windows quality checks with consistent line endings, a tolerant localization check, platform-appropriate SSH agent and mirroring tests, and a CRLF regression test.
- Moved the settings gear to the far right of the top toolbar.
- Provided an installation package with exclusion rules, optional `.bak` deletion backups and restore.

## 0.0.21 – 2026-10-30
- Added VS Code settings for file extension, name pattern and hidden-file exclusions. The file manager marks excluded items and protects them during transfers, folder sync and monitoring.
- Remote deletions default to renaming items with a `.bak` suffix. Existing backups are numbered and automatically excluded, and restore avoids overwrites. Local deletions continue to use the trash.
- Open settings from the gear. Changing settings stops active monitoring. Added German and English copy and guidance about publicly accessible backups.
- Tested rules, name collisions, restore and settings changes with service tests, rendered UI and real SFTP and SCP connections.

## 0.0.20 – 2026-10-30
- Added German and English throughout using shared language resources. Native dialogs use the VS Code localization API and English source strings. FileTandem follows the editor language by default and falls back to English.
- Added missing translations for folder sync, SSH and transfer errors and monitoring status. File sorting follows the selected language.
- Added automated checks for language catalogs, placeholders, dialog choices and both interfaces. The language bundles ship in the VSIX.

## 0.0.19 – 2026-10-29
- A changed SSH host key now offers an option to trust and connect without verification. The dialog explains the risk, and verification by typing the exact fingerprint remains available.

## 0.0.18 – 2026-10-29
- A native dialog checks host key changes after a server move. It shows the old and new fingerprints, asks for independent verification, and saves the replacement only after the new SHA-256 fingerprint is entered exactly. Canceling or leaving the key unconfirmed blocks the connection.

## 0.0.17 – 2026-10-28
- Directory refreshes preserve existing rows, selection and scroll position. A header spinner appears after 300 ms, and the list shows a loading message on initial load only.
- Batch post-transfer refreshes in 250 ms windows, prevent overlapping directory requests and discard pending updates when closing.
- Exclude the separate website checkout from the extension package.

## 0.0.16 – 2026-10-28
- Refined the Commander view with clearer action groups, simpler file tools, consistent spacing, compact path navigation and a structured monitoring status with a Stop action.
- History shows the newest jobs first, full destinations in tooltips, separate status and action areas, and an indication of failed jobs. The collapsed state is saved. Published files stop offering partial-file cleanup.
- Filters can be reset directly. Empty, loading, connection and error states offer relevant next steps. Failed refreshes no longer present stale listings as current.
- Improved theme tokens, light and dark forms, keyboard focus, accessible context menus and wrapping in narrow views. No new dependencies.
- Added an isolated VS Code preview with synthetic data for theme and layout checks. See `docs/ui-feinschliff.md` for preview and verification instructions.

## 0.0.15 – 2026-10-27
- Starting monitoring mirrors the local folder to the remote destination by transferring missing or changed files, deleting excess remote entries and reconciling empty folders and type conflicts.
- Propagate local deletions, including subfolders. Refresh the remote pane automatically and count deleted entries in the status.
- Calculate checksums during initial sync, protect external changes before deletion and honor queue pause for deletions.
- Added service tests that run without Docker, using real local file trees to cover initial sync, deletion, type conflicts and stopping.

## 0.0.14 – 2026-10-26

- Added an option to keep a remote folder up to date. It detects saved local changes recursively, including changes from other programs, and uploads them automatically. It provides visible status, a Stop action, fixed folder mapping and a guard against manual transfers on the same profile.
- Coalesce multiple saves, detect server conflicts and stop on errors or connection changes. Propagate local deletions after two observations and preserve changed remote files. Monitoring does not restart automatically after a session.
- Manual folder sync remains available for initial sync and individual runs.

## 0.0.13 – 2026-10-26

- Resolve overwrite conflicts in one modal dialog. “Replace” applies directly to the file, and the batch replacement option also applies to further conflicts in the same transfer. Removed the second prompt.

## 0.0.12 – 2026-10-26

- Added path favorites and manual recursive folder sync with a preview and transfer selection.

## 0.0.11 – 2026-10-08

- Handle F5 through a dedicated FileTandem command that preserves selection when focus moves to buttons and avoids launching an additional debugger.
- Added a native regression test with real keyboard events, an SFTP test upload and a debugger start marker. F5 debugging outside FileTandem works as before.

## 0.0.10 – 2026-10-08

- When Commander shortcuts are enabled, the file list handles F5 and F3–F8 without forwarding them to VS Code.
- Modified shortcuts and text inputs retain normal VS Code shortcuts.

## 0.0.9 – 2026-10-08

- Renamed settings, commands, views and editor URIs to `filetandem`.
- Existing settings, profiles, host key trust and SecretStorage keys migrate within the existing extension ID. New values take precedence. Interrupted transfers do not start automatically.

## 0.0.8 – 2026-10-08

- Added reproducible M6 regression checks with isolated VS Code profiles, the minimum and stable versions, installed SFTP and SCP, editor, Remote SSH, restart, reload and Restricted Mode.
- Tested real TCP interruptions, a limited remote test filesystem and a local macOS volume for disk-full scenarios, checking checksums and preservation of existing destinations.
- Added a performance harness for files over 4 GiB, 1,000 small files and 10,000 directory entries.
- Added release, usage and maintenance instructions with outstanding verification documented. Recorded the project owner's confirmation of legal approval for the product name.
- Private pre-release. No Windows or Linux approval and no Marketplace publication at this stage.

## 0.0.7 – 2026-10-08

- Added the FileTandem logo and an Open button in the Connections view.

## 0.0.6 – 2026-10-08

- Adopted the FileTandem product and Marketplace names and included the MIT license and third-party notices.

## 0.0.5 – 2026-10-07

- Added the SFTP editor with explicit write permission, Auto Save after approval, conflict checks, review and diff.
- Added private local editing for SCP files with an explicit queued upload.
- Added multiple sessions, internal drag and drop, virtualized lists, German and English, and theme and zoom checks.

## 0.0.2–0.0.4 – 2026-10-07

- Added SFTP file management, recursive transfers, a queue, conflict decisions and a recovery journal.
- Added real SCP without an SFTP fallback, verified SFTP resume and limited cleanup of partial files created by the extension.

## 0.0.1 – 2026-10-07

- Added an installable extension scaffold and technical checks for local desktop access, SSH host keys, authentication and both transfer protocols.
