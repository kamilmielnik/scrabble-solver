<div align="center">
  <p>
    <a href="https://scrabble-solver.org">
      <img alt="Scrabble Solver logo" height="120" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/public/logo.svg" />
    </a>
  </p>

  <p>
    Free, open-source, cross-platform, multi-language analysis tool for <a href="https://en.wikipedia.org/wiki/Scrabble">Scrabble</a>, <a href="https://www.scopely.com/en/games/scrabble-go">Scrabble Duel</a>, <a href="https://en.wikipedia.org/wiki/Super_Scrabble">Super Scrabble</a>, <a href="https://support-apps.discord.com/hc/en-us/articles/26502196674583-Letter-League-FAQ">Letter League</a>, <a href="https://www.nytimes.com/games/crossplay">Crossplay</a>, <a href="https://pl.wikipedia.org/wiki/Literaki">Literaki</a>, <a href="https://play.google.com/store/apps/details?id=com.he2apps.kelimelik">Kelimelik</a>, <a href="https://play.google.com/store/apps/details?id=com.foltyn.Wyrazy">Wyrazy</a> &amp; <a href="https://wordfeud.com">Wordfeud</a>
  </p>

  <p>
    Quickly find the top-scoring words using the given board and tiles
  </p>

  <p>
    Available at <a href="https://scrabble-solver.org">https://scrabble-solver.org</a> in 12 languages
  </p>

  <p>
    You can <a href="#run">run</a> it on your machine: <code>bunx scrabble-solver@latest</code>
  </p>

  <p>
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagCa.svg" alt="Flag of Catalonia" title="Catalan" />
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagNl.svg" alt="Flag of the Netherlands" title="Dutch" />
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagGb.svg" alt="Flag of United Kingdom" title="English (GB)" />
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagUs.svg" alt="Flag of United States" title="English (US)" />
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagFr.svg" alt="Flag of France" title="French" />
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagDe.svg" alt="Flag of Germany" title="German" />
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagIt.svg" alt="Flag of Italy" title="Italian" />
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagNo.svg" alt="Flag of Norway" title="Norwegian" />
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagFa.svg" alt="Flag of Iran" title="Persian" />
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagPl.svg" alt="Flag of Poland" title="Polish" />
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagRo.svg" alt="Flag of Romania" title="Romanian" />
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagEs.svg" alt="Flag of Spain" title="Spanish" />
    <img height="20" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagTr.svg" alt="Flag of Turkey" title="Turkish" />
  </p>

  <p>
    <img src="https://img.shields.io/npm/v/scrabble-solver" alt="Version" />
    <img src="https://img.shields.io/npm/l/scrabble-solver" alt="License" />
    <img src="https://img.shields.io/badge/bun-%3E=1.5-brightgreen.svg" />
    <img src="https://img.shields.io/node/v/scrabble-solver" alt="Node version" />
  </p>

  <p>
    <img src="https://github.com/kamilmielnik/scrabble-solver/actions/workflows/build.yml/badge.svg" alt="Build" />
    <img src="https://github.com/kamilmielnik/scrabble-solver/actions/workflows/lint.yml/badge.svg" alt="Lint" />
    <img src="https://github.com/kamilmielnik/scrabble-solver/actions/workflows/format.yml/badge.svg" alt="Format" />
    <img src="https://github.com/kamilmielnik/scrabble-solver/actions/workflows/e2e.yml/badge.svg" alt="E2E" />
    <img src="https://github.com/kamilmielnik/scrabble-solver/actions/workflows/unit.yml/badge.svg" alt="Unit" />
    <img src="https://github.com/kamilmielnik/scrabble-solver/actions/workflows/bunx.yml/badge.svg" alt="bunx" />
    <img src="https://github.com/kamilmielnik/scrabble-solver/actions/workflows/npx.yml/badge.svg" alt="npx" />
  </p>

  <img alt="Screencast GIF showing user interface when solving for oxyphenbutazone, which is a top-scoring word in English version of Scrabble" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/screencast.gif" />
</div>

# scrabble-solver

## Table of contents

1. [Dictionaries](#dictionaries)
2. [Run](#run)
3. [Uninstall](#uninstall)
4. [Develop](#develop)
   1. [Setup](#setup)
   2. [Run app dev server](#run-app-dev-server)
   3. [Rebuild the entire project](#rebuild-the-entire-project)
   4. [Rebuild a single package](#rebuild-a-single-package)
   5. [Add a new language](#add-a-new-language)
5. [Tech stack](#tech-stack)
6. [Related projects](#related-projects)
7. [Media](#media)

## Dictionaries

Some of the word lists below are sourced from the companion repository [kamilmielnik/scrabble-dictionaries](https://github.com/kamilmielnik/scrabble-dictionaries).

| Language    | Word list                                                                                                                                                                                               | Word definitions                                     | [Highest-scoring word](https://codesandbox.io/s/highest-scoring-words-in-scrabble-vbj1ns?file=/src/index.js) |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagCa.svg" alt="" /> Catalan | [💾](https://raw.githubusercontent.com/kamilmielnik/scrabble-dictionaries/refs/heads/master/catalan/disc.txt) [DISC](https://diccionari.totescrable.cat/) | [Viccionari](https://ca.wiktionary.org/) | flexibilitzavem (1377) |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagNl.svg" alt="" /> Dutch | [💾](https://raw.githubusercontent.com/kamilmielnik/scrabble-dictionaries/refs/heads/master/dutch/opentaal.txt) [OpenTaal](https://github.com/OpenTaal/opentaal-wordlist) | [WikiWoordenboek](https://nl.wiktionary.org/) | jacquardmachine (1593) |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagGb.svg" alt="" /> English  | [💾](https://raw.githubusercontent.com/kamilmielnik/scrabble-dictionaries/refs/heads/master/english/sowpods.txt) [SOWPODS](https://en.wikipedia.org/wiki/Collins_Scrabble_Words)                        | [Wiktionary](https://en.wiktionary.org/)              | oxyphenbutazone (1458)                                                                                       |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagUs.svg" alt="" /> English  | [💾](https://raw.githubusercontent.com/kamilmielnik/scrabble-dictionaries/refs/heads/master/english/twl06.txt) [TWL06](https://en.wikipedia.org/wiki/NASPA_Word_List)                                   | [Wiktionary](https://en.wiktionary.org/)              | oxyphenbutazone (1458)                                                                                       |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagFr.svg" alt="" /> French   | [💾](https://raw.githubusercontent.com/Thecoolsim/French-Scrabble-ODS8/main/French%20ODS%20dictionary.txt) [ODS8](https://github.com/Thecoolsim/French-Scrabble-ODS8)                                   | [Wiktionnaire](https://fr.wiktionary.org/)           | schizothymiques (1566)                                                                                       |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagDe.svg" alt="" /> German   | [💾](https://raw.githubusercontent.com/hippler/german-wordlist/master/words.txt) [hippler/german-wordlist](https://github.com/hippler/german-wordlist)                                                  | [DWDS](https://www.dwds.de)                          | polytoxikomanem (1512)                                                                                       |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagIt.svg" alt="" /> Italian | [💾](https://raw.githubusercontent.com/kamilmielnik/scrabble-dictionaries/refs/heads/master/italian/zinga.txt) [ZINGA](https://github.com/scrabblewords/scrabblewords) | [Wikizionario](https://it.wiktionary.org/), [De Mauro](https://dizionario.internazionale.it/) | zigzagherebbero (1971) |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagNo.svg" alt="" /> Norwegian (Bokmål) | [💾](https://raw.githubusercontent.com/kamilmielnik/scrabble-dictionaries/refs/heads/master/norwegian/nsf2026.txt) [NSF-ordlista 2026](https://www2.scrabbleforbundet.no/?p=5578) | [Bokmålsordboka](https://ordbokene.no/), [NAOB](https://naob.no/) | hullbåndpuncher (1458) |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagFa.svg" alt="" /> Persian  | [💾](https://raw.githubusercontent.com/MansourM/persian-to-persian-dictionary/main/moein/words.txt) [MansourM/persian-to-persian-dictionary](https://github.com/MansourM/persian-to-persian-dictionary) | [واژه یاب](https://vajehyab.com)                     | ‏(756) اگزیستانسیالیست                                                                                       |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagPl.svg" alt="" /> Polish   | [💾](https://sjp.pl/slownik/growy/) [SJP.PL](https://sjp.pl/slownik/dp.phtml)                                                                                                                           | [SJP.PL](https://sjp.pl)                             | współposiądźmyż (1512)                                                                                       |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagRo.svg" alt="" /> Romanian | [💾](https://dexonline.ro/static/download/scrabble/loc-flexiuni-5.0.zip) [LOC 5](https://dexonline.ro/scrabble)                                                                                         | [dexonline](https://dexonline.ro/)                   | luxemburghezele (1944)                                                                                       |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagEs.svg" alt="" /> Spanish  | [💾](https://github.com/kamilmielnik/scrabble-dictionaries/blob/master/spanish/file-2017.txt) [FILE 2017](https://www.facebook.com/Escrablistica)                                                       | [Diccionarios.com](https://www.diccionarios.com/)    | flexibilizabais (1323)                                                                                       |
| <img height="12" src="https://raw.githubusercontent.com/kamilmielnik/scrabble-solver/master/packages/scrabble-solver/src/icons/FlagTr.svg" alt="" /> Turkish  | [💾](https://github.com/kamilmielnik/scrabble-dictionaries/blob/master/turkish/kelimelik.txt) Kelimelik                                                                                                 | [Türk Dil Kurumu Sözlükleri](https://sozluk.gov.tr/) | peygamberdevesi (1323)                                                                                       |

## Run

You can run Scrabble Solver on your machine - all you need is [Bun](https://bun.sh/) 1.5 or later.

```Shell
bunx scrabble-solver@latest
```

Alternatively you can use [Node.js](https://nodejs.org/) 24 or later instead.
```Shell
npx scrabble-solver@latest
```

Give it a while to install and download dictionaries. When it's done it will automatically open http://localhost:3333/ in your browser.

Hit <kbd>Ctrl</kbd> + <kbd>C</kbd> in your terminal to exit the app and shut down the server.

## Uninstall

Dictionaries and logs are stored in `$HOME/.scrabble-solver`.
`$HOME` location is acquired using [`os.homedir()`](https://nodejs.org/api/os.html#oshomedir).

```Shell
rm -rf $HOME/.scrabble-solver
```

## Develop


> [!WARNING]
> AI-generated contributions will not be accepted.

----

The following steps are required only if you want to make changes to the source code.

### Setup

One-time project setup.

```Shell
git clone https://github.com/kamilmielnik/scrabble-solver.git
cd scrabble-solver
bun install
bun run build
```

To run the e2e tests, also install the browsers they use. `--with-deps` installs the system libraries the browsers need too, so it asks for the `sudo` password on Linux.

```Shell
bunx playwright install --with-deps chromium firefox webkit
```

### Run app dev server

The following command will serve the app at http://localhost:3000/.

```Shell
bun run dev
```

Note: hot code reload works only for the [`scrabble-solver`](https://github.com/kamilmielnik/scrabble-solver/tree/master/packages/scrabble-solver) package. If you make changes to any other package, you will need to rebuild it ([see below](#rebuild-a-single-package)).

### Rebuild the entire project

```Shell
bun run build
```

### Rebuild a single package

For convenience, here's a list of commands to rebuild every package individually.

```Shell
bun run --filter @scrabble-solver/configs build
bun run --filter @scrabble-solver/constants build
bun run --filter @scrabble-solver/dictionaries build
bun run --filter @scrabble-solver/logger build
bun run --filter scrabble-solver build
bun run --filter @scrabble-solver/solver build
bun run --filter @scrabble-solver/types build
bun run --filter @scrabble-solver/word-definitions build
bun run --filter @scrabble-solver/word-lists build
```

### Add a new language

1. Find and download a flag representing the locale in an SVG format
   - I usually find them at https://commons.wikimedia.org/
2. Rename the file to `FlagXX.svg` and put it in [packages/scrabble-solver/src/icons](https://github.com/kamilmielnik/scrabble-solver/tree/master/packages/scrabble-solver/src/icons)
3. Export the SVG file in [packages/scrabble-solver/src/icons/index.ts](https://github.com/kamilmielnik/scrabble-solver/blob/master/packages/scrabble-solver/src/icons/index.ts)
4. Add IETF language tag for the new locale in [packages/types/src/Locale.ts](https://github.com/kamilmielnik/scrabble-solver/blob/master/packages/types/src/Locale.ts)
5. Rebuild the types package
   ```Shell
   bun run --filter @scrabble-solver/types build
   ```
6. Add locale configuration in [packages/scrabble-solver/src/i18n/constants.ts](https://github.com/kamilmielnik/scrabble-solver/blob/master/packages/scrabble-solver/src/i18n/constants.ts)
7. Update locale-detecting code in [packages/scrabble-solver/src/state/settings/lib.ts](https://github.com/kamilmielnik/scrabble-solver/blob/master/packages/scrabble-solver/src/state/settings/lib.ts)
8. Add game configs for the new locale in [packages/configs/src/languages](https://github.com/kamilmielnik/scrabble-solver/blob/master/packages/configs/src/languages)
   - List the letters of the word list that have no tile in `blankOnlyCharacters`, so that blanks can stand for them
9. Add an export for these locale configs in [packages/configs/src/languages/index.ts](https://github.com/kamilmielnik/scrabble-solver/blob/master/packages/configs/src/languages/index.ts)
10. Add a translation file in [packages/scrabble-solver/src/i18n/languages](https://github.com/kamilmielnik/scrabble-solver/tree/master/packages/scrabble-solver/src/i18n/languages) and fill it with translations
    - Copy any existing file, e.g. `english.json` and modify it
11. Add an entry for the translations in [packages/scrabble-solver/src/i18n/i18n.ts](https://github.com/kamilmielnik/scrabble-solver/tree/master/packages/scrabble-solver/src/i18n/i18n.ts)
12. Add a function to fetch the list of words in the new locale in [packages/word-lists/src/getWordList.ts](https://github.com/kamilmielnik/scrabble-solver/blob/master/packages/word-lists/src/getWordList.ts)
13. Add a function to fetch the word definition in the new locale in [packages/word-definitions/src/crawl.ts](https://github.com/kamilmielnik/scrabble-solver/blob/master/packages/word-definitions/src/crawl.ts)
14. Add a function to parse the word definition crawled in the previous step in [packages/word-definitions/src/parse.ts](https://github.com/kamilmielnik/scrabble-solver/blob/master/packages/word-definitions/src/parse.ts)
    - Bonus points for adding tests in [packages/word-definitions/src/parse.test.ts](https://github.com/kamilmielnik/scrabble-solver/blob/master/packages/word-definitions/src/parse.test.ts)
15. Add a transliteration function in [packages/scrabble-solver/src/lib/localeTransliterate.ts](https://github.com/kamilmielnik/scrabble-solver/blob/master/packages/scrabble-solver/src/lib/localeTransliterate.ts)
16. Set `boardImages` in the locale configuration from step 6 to `true` only if the network that reads boards from images knows all letters of the language
    - Unit tests check it, see [training/board-reader](https://github.com/kamilmielnik/scrabble-solver/tree/master/training/board-reader) for adding letters

## Tech stack

- [TypeScript](https://www.typescriptlang.org/)
- [Bun](https://bun.sh/docs)
- [Node.js](https://nodejs.org/)
- [@kamilmielnik/gaddag](https://github.com/kamilmielnik/gaddag)
- [Next.js](https://nextjs.org/)
- [Workbox](https://developer.chrome.com/docs/workbox/)
- [React](https://reactjs.org/)
- [Redux](https://redux.js.org/)
- [Redux Toolkit](https://redux-toolkit.js.org/)
- [Redux-Saga](https://redux-saga.js.org/)
- [SCSS](https://sass-lang.com/)
- [CSS Modules](https://github.com/css-modules/css-modules)
- [include-media](https://eduardoboucas.github.io/include-media/)
- [Lerna](https://lerna.js.org/)
- [Nx](https://nx.dev/)
- [Playwright](https://playwright.dev/)

## Related projects

### @kamilmielnik/gaddag

The [GADDAG](https://en.wikipedia.org/wiki/GADDAG) data structure powering the solver. Dictionaries are stored as a GADDAG, which is what makes it possible to generate moves anchored on tiles already placed on the board.

- GitHub: https://github.com/kamilmielnik/gaddag
- npm: https://www.npmjs.com/package/@kamilmielnik/gaddag

### Lexatious

The user interface and source code for the web front end of Lexatious is based on Scrabble Solver.

- Web: https://lexatious.com
- GitHub: https://github.com/ericgjackson/lexatious_web

### ScrabbleBench

A benchmark by Sunny Bala measuring how well large language models play Scrabble. Models are asked only for the word they want to play - Scrabble Solver then finds the optimal placement of that word on the board.

- Web: https://sunnybala.github.io/scrabblebench/
- GitHub: https://github.com/sunnybala/scrabblebench

## Media

- [5 Free Scrabble Solver Websites To Quickly Find Top Scoring Words](https://www.ilovefreesoftware.com/05/featured/free-scrabble-solver-websites-to-quickly-find-top-scoring-words.html)
