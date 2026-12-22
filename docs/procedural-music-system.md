# Campaign music

## Playback

`MusicManager` crossfades between the recording of *The Far Side of Dawn* and the sector scores. The menu, quiet sector introductions, the prologue, peaceful crossings, refit bay and victory share one ambient playhead. During a crossing, proximity controls the gain and spacing of a five-note response. Each tone uses the music bus, so mute, pause and fades apply. Each sector has its own stage theme. Sectors 3–14 switch to a boss arrangement when the boss arrives. The first two boss arrangements are available on the development soundboard.

`ambientTheme.ts` decodes the stereo recording once on demand. The 48 kHz MP3 contains a 4,096,000-frame loop and one second of wrapped audio at each end. Preserve those handles when re-encoding to keep codec padding outside the loop. The recording uses the dry path and shares volume, ducking, pause and limiting with the synthesized tracks. A failed download or decode falls back to the opening stage theme.

Gemini uses the lead and pulse as two voices. Destroying one pilot removes a voice and raises the tempo by 12 BPM. The epilogue brings back the opening melody at 80 BPM without percussion, with one chime per cut.

## Writing a cue

Each level in `src/config/levels/definitions` passes two cues to `createScore` in `music/score.ts`. Choose a palette and the frequency of the tonic. Each cue supplies its tempo in quarter notes per minute, mode, chord degrees and three parts.

- Write one chord degree per bar. The bass and pulse follow the chord root. The lead measures from the tonic so a melody can hold across changing chords. All three use semitone offsets. Pitches outside the mode move to the nearest scale tone, with ties going down.
- Each row contains eighth notes. Use up to eight slots in 4/4 or seven in Tideglass’s 7/8 or six in the Migration’s 6/8. A number starts a note. A null or an omitted trailing slot leaves space for decay. An empty row leaves a whole bar open.
- Bass repeats every bar, pulse every two bars and lead every four or eight. The sequencer advances in sixteenths across bar lines. A new onset shortens the preceding note. The opening theme states E, B, C♯, G♯, A across two bars. Eventide answers it in minor.
- The 16-bar arrangement varies the accompaniment each time the melody returns. Section intensity brings in the pulse, lead and percussion. Density thins pulse and noise while keeping melodic onsets intact.
- `synthesis.ts` caches harmonic waveforms per audio context. The pad spreads two slightly detuned voices across the stereo field and swells on the root, fifth, ninth and tenth. Bass and kick stay dry. Other voices feed the reverb and a three-sixteenth echo.

## Verification

Run `bun test tests/music*.test.ts tests/harmonicProgression.test.ts tests/polyrhythm.test.ts tests/levelValidation.test.ts` to check the opening phrase, scale membership, rhythm, arrangement and configuration.

Run `bun run dev` and open `/soundboard.html` to audition stage, boss and surface cues or measure the mix. Surface buttons play the neutral arrangement. In the game the visit controls its mix. Check the first and second statements, the loop point, the transition from ambient flight into combat and the handoff to a boss. Verify that fire, damage and pickup sounds stay clear.

## Radio and credits

The speaker’s first line cues a short signature through the current music bus. A storm discharge contributes a quiet fifth and a close approach adds a low hull tone. Entering a fold pairs two slightly detuned tones. On the final return, three nine-second shots use the opening theme at 80 BPM. The credits bring back the shared playhead of *The Far Side of Dawn* with a low answering line.

## English performances

The client selects from 261 short, locally hosted recordings across the campaign and New Game+. New mixes use 64 kbps mono, and the original 80 kbps clips remain in place until their lines change. The radio script selects a speaker and caption by stable line ID. A generated manifest pins the source fingerprint and clip duration. Story captions allow at least five seconds per line, with extra time for longer text and a two-second margin on the recorded duration. Queued calls expire when there is too little time left to play them. An urgent call takes the next available slot. Once speech starts, its deadline no longer applies. All cues are optional. Missing audio leaves the caption and gameplay available.

`VoiceTrack` uses the game audio context. It keeps four recent requests in its cache and plays one source at a time. Flight dialogue starts in a clear corner. When a hazard enters that corner, the backdrop and portrait turn translucent for the rest of the line. The words stay in place. A failed lookahead can be retried at playback. A line arriving more than two seconds after its cue falls back to captions. Film timing waits for an active voice to finish. Voice gain has its own slider. Speech lowers the music by about 2.85 dB through a separate gain stage. Pause and visibility use the shared audio clock. Skip and shutdown cancel pending playback.

The production tools use the ElevenLabs CLI and FFmpeg. The shipped game needs neither tool. ECHO uses Alice, Elara uses Sarah, Veyra uses Matilda and the Architect uses Bill. The other roles use Callum, Roger, Lily, Charlie and Eric. Jessica plays the survey pilot. The radio filter and key click are applied offline. Elara's archive has a delayed reflection. Her live channel is dry.

- Run `bun run art:voices` to see how many new performances a script change needs. This sends no requests.
- Run `bun run art:voices --generate` to produce the missing takes using the signed-in workspace. This uses credits. The tool reuses unchanged published mixes and caches clean takes in `output/v10/dry`.
- Use `--generate --remix` to process cached masters again after editing the filters. Review the mixes, timing and budget before publishing changes. Keep credentials and dry masters outside the game and repository.

## Music on the surface

Write an eight-bar melody and a four-bar response for each world in `src/config/shoreMusic.ts`. Vite packs these with the lazy destination data. Both flight and surface music use the same eighth-note grid, including Mira Shoal’s seven slots and Nacre’s six. The surface keeps the sector mode and chord sequence at a common 110 Hz tonic, two octaves below the discovery chimes. Keep the three ordered tuning notes in that scale.

Each visit owns its layers. Daylight opens the pad filter, dawn brings out the lead, night brings out the reply and storms strengthen the bass. Encounters lift both voices. When the driving HUD goes idle, four seconds of music lead into an eight-second fade to 46% of cruising gain. The sequencer keeps playing through the fade. Existing tails decay naturally. Movement or a story event brings the mix back without restarting the phrase. Boarding plays the five-note opening contour in the planet’s mode. Music, speech, SFX, engines and environment have separate volume controls. Older saves seed the last two from SFX.

## Low passes

A low pass takes the weight out of the score. `thinScore` slides a high-pass filter on the music bus from 12 to 180 Hz while the ground covers the screen, and opens it again in a fraction of a second when the command ship arrives. Air rushes past on the engine channel during the descent and the climb. Voices and effects bypass the filter. Leaving the sector always restores the score.

## From orbit to the surface

The 2.8-second docking clip follows the station approach. Clamp release plays at undock, followed by ignition at 24% of the departure shot. The descent, gear, suspension, ramp and wheels follow the landing pose. Cinematic sounds use SFX. The engine control covers propulsion and surface contact while exploring.

ElevenLabs effects are mastered offline with the synthesized docking cues. Each visit loads one local recording named after the surface event, with a filtered mix for each region. Only rain worlds request the roof patter. The simulated weather drives thunder even when graphics quality suppresses the flash. Distance is estimated from storm intensity. The mixer schedules up to two overlapping rolls on the audio clock and pans each towards its strike. Sheltering or opening a panel stops pending rolls. Voice playback reduces engine and environmental gain to 54%.

The 14 surface conversations (28 lines) and four lines in *The first lamp* use the existing radio mixer and the local voice volume setting.

Approaching a weather front pans the local chord towards its centre. Panning falls back to the regular music bus where stereo positioning is unavailable. At the final crossing, the surviving crews contribute notes in sequence. Both follow the existing music volume and pause settings. The roll call uses the selected radio setting and caption text remains available when voice playback fails.
