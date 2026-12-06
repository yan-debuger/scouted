# WebStorm inspection summary

Generated 2026-12-06T14:05:55.904Z from `inspect.sh` (Project Default profile). 39 findings in project files.

| Inspection | Count |
|---|---|
| CssUnusedSymbol | 12 |
| JSUnusedGlobalSymbols | 7 |
| TypeScriptFieldCanBeMadeReadonly | 6 |
| GrazieStyle | 5 |
| DuplicatedCode | 2 |
| HtmlUnknownTarget | 2 |
| JSDeprecatedSymbols | 2 |
| GrazieInspection | 1 |
| HtmlRequiredLangAttribute | 1 |
| UnnecessaryLocalVariableJS | 1 |

## Findings

- **CssUnusedSymbol** `src/style.css:14` Selector ready is never used
- **CssUnusedSymbol** `src/style.css:16` Selector results is never used
- **CssUnusedSymbol** `src/style.css:21` Selector results is never used
- **CssUnusedSymbol** `src/style.css:28` Selector slot is never used
- **CssUnusedSymbol** `src/style.css:29` Selector letter is never used
- **CssUnusedSymbol** `src/style.css:31` Selector letter is never used
- **CssUnusedSymbol** `src/style.css:32` Selector arrow is never used
- **CssUnusedSymbol** `src/style.css:33` Selector arrow is never used
- **CssUnusedSymbol** `src/style.css:33` Selector letter is never used
- **CssUnusedSymbol** `src/style.css:47` Selector results is never used
- **CssUnusedSymbol** `src/style.css:52` Selector cardview is never used
- **CssUnusedSymbol** `src/style.css:56` Selector results is never used
- **DuplicatedCode** `src/core/fx.ts:28` Duplicate code: lines 28-29
- **DuplicatedCode** `src/core/fx.ts:41` Duplicate code: lines 41-41
- **GrazieInspection** `src/card.ts:128` A determiner may be missing.
- **GrazieStyle** `src/scoring.ts:20` American English uses '-er' instead of '-re'
- **GrazieStyle** `src/scoring.ts:29` American English does not double '-l-' in suffixes
- **GrazieStyle** `scripts/make-icons.mjs:1` American English uses '-iz-' in suffixes
- **GrazieStyle** `src/stages/track.ts:95` American English uses '-er' instead of '-re'
- **GrazieStyle** `src/core/audio.ts:2` American English uses '-iz-' in suffixes
- **HtmlRequiredLangAttribute** `scripts/make-icons.mjs:8` Missing required 'lang' attribute
- **HtmlUnknownTarget** `index.html:8` Cannot resolve file 'icon.svg'
- **HtmlUnknownTarget** `index.html:9` Cannot resolve file 'icon-192.png'
- **JSDeprecatedSymbols** `src/card.ts:164` Deprecated symbol used, consult docs for better alternative
- **JSDeprecatedSymbols** `src/card.ts:170` Deprecated symbol used, consult docs for better alternative
- **JSUnusedGlobalSymbols** `playwright.config.ts:3` Unused default export
- **JSUnusedGlobalSymbols** `src/core/rng.ts:12` Unused method int
- **JSUnusedGlobalSymbols** `src/core/rng.ts:13` Unused method pick
- **JSUnusedGlobalSymbols** `src/core/rng.ts:19` Unused constant easeInOut
- **JSUnusedGlobalSymbols** `src/core/audio.ts:75` Unused method tick
- **JSUnusedGlobalSymbols** `src/core/audio.ts:93` Unused method stamp
- **JSUnusedGlobalSymbols** `src/game.ts:419` Unused property cardLink
- **TypeScriptFieldCanBeMadeReadonly** `src/stages/track.ts:16` Field can be readonly
- **TypeScriptFieldCanBeMadeReadonly** `src/ui/results.ts:16` Field can be readonly
- **TypeScriptFieldCanBeMadeReadonly** `src/ui/results.ts:17` Field can be readonly
- **TypeScriptFieldCanBeMadeReadonly** `src/game.ts:30` Field can be readonly
- **TypeScriptFieldCanBeMadeReadonly** `src/game.ts:32` Field can be readonly
- **TypeScriptFieldCanBeMadeReadonly** `src/game.ts:44` Field can be readonly
- **UnnecessaryLocalVariableJS** `src/ui/results.ts:97` Local variable s is redundant
