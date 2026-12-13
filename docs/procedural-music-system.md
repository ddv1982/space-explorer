# Campaign music

## Playback

`MusicManager` crossfades between the recording of *The Far Side of Dawn* and the sector scores. The menu, opening flights, quiet approaches in sectors 1 and 2, the prologue, peaceful crossings, refit bay and victory share one ambient playhead. During a crossing, proximity controls the gain and spacing of a five-note response. Each tone uses the music bus, so mute, pause and fades apply. Each sector has its own stage theme. Sectors 3–14 switch to a boss arrangement when the boss arrives. The first two boss arrangements are available on the development soundboard.

`ambientTheme.ts` decodes the stereo recording once on demand. The 48 kHz MP3 contains a 4,096,000-frame loop and one second of wrapped audio at each end. Preserve those handles when re-encoding to keep codec padding outside the loop. The recording uses the dry path and shares volume, ducking, pause and limiting with the synthesized tracks. A failed download or decode falls back to the opening stage theme.

Gemini uses the lead and pulse as two voices. Destroying one pilot removes a voice and raises the tempo by 12 BPM. The epilogue brings back the opening melody at 80 BPM without percussion, with one chime per cut.

## Writing a cue

Each level in `src/config/levels/definitions` passes two cues to `createScore` in `music/score.ts`. Choose a palette and the frequency of the tonic. Each cue supplies its tempo in quarter notes per minute, mode, chord degrees and three parts.

- Write one chord degree per bar. The bass and pulse follow the chord root. The lead measures from the tonic so a melody can hold across changing chords. All three use semitone offsets. Pitches outside the mode move to the nearest scale tone, with ties going down.
- Each row contains eighth notes. Use up to eight slots in 4/4 or seven in Tideglass’s 7/8 or six in the Migration’s 6/8. A number starts a note. A null or an omitted trailing slot leaves space for decay. An empty row leaves a whole bar open.
- Bass repeats every bar, pulse every two bars and lead every four or eight. The sequencer advances in sixteenths across bar lines. A new onset shortens the preceding note. The opening theme states E, B, C♯, G♯, A across two bars. Eventide answers it in minor.
- The 16-bar arrangement varies the accompaniment each time the melody returns. Section intensity brings in the pulse, lead and percussion. Density thins pulse and noise while keeping melodic onsets intact.
- `instrument.ts` caches harmonic waveforms per audio context. The pad spreads two slightly detuned voices across the stereo field and swells on the root, fifth, ninth and tenth. Bass and kick stay dry. Other voices feed the reverb and a three-sixteenth echo.

## Verification

Run `bun test tests/music*.test.ts tests/harmonicProgression.test.ts tests/polyrhythm.test.ts tests/levelValidation.test.ts` to check the opening phrase, scale membership, rhythm, arrangement and configuration.

Run `bun run dev` and open `/soundboard.html` to audition every cue or measure the mix. Check the first and second statements, the loop point, the transition from ambient flight into combat and the handoff to a boss. Verify that fire, damage and pickup sounds stay clear.

## Radio and credits

The speaker’s first line cues a short signature through the current music bus. A storm discharge contributes a quiet fifth and a close approach adds a low hull tone. Entering a fold pairs two slightly detuned tones. On the final return, three nine-second shots use the opening theme at 80 BPM. The credits bring back the shared playhead of *The Far Side of Dawn* with a low answering line.
