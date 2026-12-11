# GymTracker agent instructions

## Start here

- Open [the project guide](docs/README.md) first for app context and a map from features to their owning files. Follow the relevant links before searching broadly.
- Read [the UI/UX workflow](docs/ui-ux.md) before proposing or changing an interface, interaction, or user flow.
- Use [the Android testing guide](docs/android-testing.md) when asked to open or update GymTracker on the QEMU emulator through ADB.
- Use the guides to narrow what you load. Read the relevant source and tests to verify current behavior. Use `rg` for specific symbols and paths when the guide leaves a gap.
- Treat [older proposals](docs/proposals/README.md) as historical context. Open one when the task calls for that proposal.

## Ask before implementing

- Before implementing any requested project change, inspect the relevant files or flow, then ask the user to clarify or confirm the goal, scope, and expected result. Wait for their reply before editing. For a precise request, ask one focused confirmation question. For broader work, ask a batch of concrete questions.
- Follow up when an answer leaves a decision that would change the result. Reuse earlier answers and preferences. Briefly recap the agreed outcome before implementing.
- For UI/UX work, ask about the shortest path to the goal, what users should see first, and which advanced controls need to stay easy to find. Follow the [UI/UX workflow](docs/ui-ux.md) for design questions and verification.

## Design for low friction

- Minimize taps, typing, and navigation steps for common tasks. Use predictable navigation, clear primary actions, and helpful defaults. Keep advanced controls available where users expect them.
- Keep screens clean and copy short. Give labels, instructions, and feedback a clear purpose.

## Make and verify changes

- Keep screens and components in `src/views/`, screen state and actions in `src/view-models/`, and persistence in the existing storage files. Add files near the feature they support and use names that match what users see in the app.
- When changing persisted behavior, check both the native SQLite and web storage implementations. Preserve existing workout data and draft recovery.
- Run `npm run typecheck` and `npm test` for source changes. Check the affected flow visually for UI changes and report the platforms verified.
- Update the relevant guide when a change moves files, changes a documented behavior, or invalidates a test or run command.
