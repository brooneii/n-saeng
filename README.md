# N-Saeng (N生) — one life, seven rooms

A short life-simulation story game for the browser. You live one person's life from age 5 to 35 across seven small 3D rooms. Nobody tells you your stats: you only see how your choices feel, and at 35 the life you built shows you where it went. Twelve endings.

## Credits and AI use

- **Concept and design document:** the N-Saeng game plan, by the entrant.
- **Built with Claude (Anthropic)** in Claude Code: story text, all code, the seven rooms (modelled by a Blender Python script and light-baked in Cycles), characters, minigames, and the music and sound, which are synthesized in code with Web Audio.
- No generated images, no recorded audio and no stock assets.
- Fonts: Inter, Fraunces and Noto Serif KR (SIL Open Font License, see `fonts/LICENSES.txt`). 3D: three.js (MIT, see `vendor/three-LICENSE.txt`).

## Play

Open `index.html` in a recent browser with WebGL (tested in Microsoft Edge at desktop and phone sizes). No install and no server: it also runs straight from the unzipped folder. A playthrough takes about 15–20 minutes.

- Click or tap a choice, or press its number key. Continue with Enter or Space.
- Five small games along the way: block tower, memory cards, rhythm, sneaking out of night study, and a side project at work. Four have a Skip button, and you can choose to stay at your desk instead of sneaking out; the story goes on either way.
- A phone interview is answered against a timer; if it runs out, you freeze.
- Your endings are kept in this browser under **Memories**.

## Files

| File | What |
|---|---|
| `story.js` | The life: questions, hidden stats, scenes, feelings, endings |
| `game.js` | Flow from title to ending, choice cards, memories |
| `minigames.js` | The five small games |
| `world.js` | three.js scene, rooms, characters, camera |
| `rooms/*.js` | The seven baked rooms (glb files wrapped as script so they load from file://) |
| `audio.js` | Web Audio music beds and sound effects |
| `ui.js`, `ink.js` | Layout helpers and measured offsets that centre button text on its real ink |
| `index.html`, `style.css` | Page and UI |
