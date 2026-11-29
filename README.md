# Zakodou 雑魚道

Start as a tiny zako (small fry) and grow into a bigger fish every 10 levels by learning kanji.

A free kanji study site covering all JLPT levels, N5 to N1 (2,211 kanji).

- Flashcards with spaced repetition, for reading and writing
- Quiz, matching, memory, word search, crossword and a mixed challenge mode
- Stroke-order practice and search by drawing
- Study sets to choose which kanji you work on

Everything runs in the browser. Progress is saved only in your own browser (Settings has a backup button). There are no accounts and nothing is sent to a server.

## Data and licenses

- Kanji, vocabulary and components: KANJIDIC2, JMdict and KRADFILE by the [Electronic Dictionary Research and Development Group](https://www.edrdg.org/), CC BY-SA 4.0
- Stroke data: [KanjiVG](https://kanjivg.tagaini.net/) by Ulrich Apel, CC BY-SA 3.0
- Example sentences: the Tanaka Corpus, maintained by the [Tatoeba](https://tatoeba.org/) project, CC BY 2.0 FR
- Flashcards are scheduled like Anki's default scheduler (SM-2). Libraries: [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) for the FSRS option and [WanaKana](https://github.com/WaniKani/WanaKana) for kana typing, MIT (licence files in `lib/`). Optional accounts use Firebase Authentication and Cloud Firestore (project fude-kanji).

The processed data files in `data/` are shared under the same CC BY-SA terms. Full credits are on the site's "Data sources and licenses" page.
