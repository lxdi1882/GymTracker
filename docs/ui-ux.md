# UI/UX collaboration

## Ask before implementing

Look at the existing screen and trace what happens before and after it. Ask about the user's goal before changing any UI, interaction, copy, or flow. For open-ended design work, ask an initial batch of roughly three to six questions when that many choices matter. For a precise request, ask one focused confirmation question. Offer concrete choices and explain the practical tradeoffs when they help the user decide.

- **Goal and moment.** What should become faster or clearer? Is this for someone mid-workout, setting up a routine, or reviewing progress afterward?
- **Scope and platform.** Which screens or steps are in scope? Should the design prioritize a phone during a workout, the web preview, or both?
- **Hierarchy.** What should users see or be able to tap first? Which details should stay on the screen, and which could open on demand?
- **Effort.** Which taps, fields, or screens slow this task down today? What can the app prefill, remember, or offer as a shortcut? Which actions still need an explicit choice?
- **Flow.** Where should this start and end? Should it be a full screen, a sheet, or an inline action? How should Back, cancel, and resume behave?
- **Appearance.** How closely should this follow the current theme? Is there a reference, and which parts of it should guide the result?
- **Feedback and edge states.** Should the action use a tap, a swipe, or both? What should happen with no history, a partially logged session, or an action that needs undo?

Wait for the user's reply before editing. Ask another round when an answer changes the flow or leaves a material decision open. Once the brief is clear, recap the agreed direction in plain language. When a sketch would help decide between layouts, show options before implementing.

## Make common tasks fast

- Trace the path from the user's starting point to the result. Remove redundant taps, repeated entry, and extra screens. Prioritize frequent actions such as logging the next set or resuming a workout.
- Make the next action easy to spot. Keep navigation and labels consistent, use predictable Back behavior, and preserve progress when users return to a task.
- Use sensible defaults and remember prior choices where helpful. Keep advanced controls available through clearly labeled actions near the task they support.
- Keep copy short. Use familiar terms and concise labels. Keep instructions and feedback that help users act, understand an important state, or recover from an error. Remove repeated headings, filler, and copy that restates a visible control.

## Build from the existing app

- Use [the view folder](../src/views/) and the [project guide](README.md) to find the closest screen or component. Start theme work in [theme.ts](../src/theme.ts) and check the app's light and dark variants.
- Use the existing primitives in [motion.tsx](../src/motion.tsx) and [motion-sheet.tsx](../src/motion-sheet.tsx) for animation and sheets. Check reduced motion and provide an accessible alternative for hidden gestures.
- Walk the common path with representative data. When changing a flow, compare the taps and required inputs before and after, and check that advanced actions are still easy to find. For workout changes, check small screens, keyboard behavior, and back or resume actions when affected. Report where the flow was tested.
- Use the [Android testing guide](android-testing.md) to open or refresh the current checkout on the QEMU emulator before checking Android UI.
