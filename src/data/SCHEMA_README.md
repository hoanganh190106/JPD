# Kiến trúc dữ liệu đa bậc JLPT (`N5` / `N4` / `N3`)

Web tự động đọc dữ liệu theo bậc đang chọn thông qua [levelRegistry.js](./levelRegistry.js).
Dữ liệu tập trung vào **Từ vựng**, **Kanji theo chủ đề** và **Bài tập trắc nghiệm Kanji** — giao diện tự động nhận diện danh sách bài học, chủ đề, flashcard, bảng lưới, đề trắc nghiệm và lưu tiến độ `localStorage` riêng theo từng bậc.

## Vị trí file dữ liệu

| Loại dữ liệu | N5 | N4 | N3 |
| --- | --- | --- | --- |
| Từ vựng | `src/data/vocabulary_b1_11.json` | `src/data/n4/vocabulary.json` | `src/data/n3/vocabulary.json` |
| Kanji theo chủ đề | `src/data/kanji_n5.json` | `src/data/n4/kanji.json` | `src/data/n3/kanji.json` |
| Bài tập trắc nghiệm Kanji | `src/data/kanji_n5_exercises.json` (130 câu) | *(chưa nạp)* | *(chưa nạp)* |

## Khóa `localStorage` riêng theo từng bậc
- **N5:** `jpd133_vocab_status_v2`, `jpd133_vocab_direction_v1`, `jpd_kanji_n5_status_v1`, `jpd_kanji_quiz_n5_v1`
- **N4:** `jpd_vocab_status_n4`, `jpd_vocab_direction_n4`, `jpd_kanji_status_n4`, `jpd_kanji_quiz_n4_v1`
- **N3:** `jpd_vocab_status_n3`, `jpd_vocab_direction_n3`, `jpd_kanji_status_n3`, `jpd_kanji_quiz_n3_v1`
