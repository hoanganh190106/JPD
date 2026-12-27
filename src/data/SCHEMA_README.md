# Kiến trúc dữ liệu đa bậc JLPT (`N5` / `N4` / `N3`)

Web tự động đọc dữ liệu theo bậc đang chọn thông qua [levelRegistry.js](./levelRegistry.js).
Khi nạp dữ liệu vào các file JSON của **N4** (`src/data/n4/*.json`) hoặc **N3** (`src/data/n3/*.json`), giao diện tự động nhận diện danh sách bài học, chủ đề, flashcard, bảng lưới, bài tập trắc nghiệm và lưu tiến độ `localStorage` riêng theo từng bậc — **không cần sửa code UI**.

## Vị trí file dữ liệu

| Loại dữ liệu | N5 (giữ nguyên key cũ) | N4 | N3 |
| --- | --- | --- | --- |
| Từ vựng | `src/data/vocabulary_b1_11.json` | `src/data/n4/vocabulary.json` | `src/data/n3/vocabulary.json` |
| Bài tập từ vựng | `src/data/vocab_exercises.json` | `src/data/n4/vocab_exercises.json` | `src/data/n3/vocab_exercises.json` |
| Ví dụ bài tập từ vựng | `src/data/exercise_examples.json` | `src/data/n4/exercise_examples.json` | `src/data/n3/exercise_examples.json` |
| Bài tập ngữ pháp | `src/data/grammar_exercises.json` | `src/data/n4/grammar_exercises.json` | `src/data/n3/grammar_exercises.json` |
| Bảng tham khảo ngữ pháp | `src/data/grammar_reference.json` | `src/data/n4/grammar_reference.json` | `src/data/n3/grammar_reference.json` |
| Kanji theo chủ đề | `src/data/kanji_n5.json` | `src/data/n4/kanji.json` | `src/data/n3/kanji.json` |

## Schema JSON chuẩn

### 1. Từ vựng (`vocabulary.json`)
```json
[
  {
    "id": 1,
    "lesson": 1,
    "topic": "Tên chủ đề / mục nhỏ",
    "word_jp": "食べる",
    "reading": "たべる",
    "meaning_vi": "Ăn",
    "example_jp": "朝ご飯を食べます。",
    "example_vi": "Tôi ăn bữa sáng."
  }
]
```

### 2. Bài tập từ vựng (`vocab_exercises.json`)
```json
[
  {
    "id": 101,
    "lesson": 1,
    "type": "multiple_choice",
    "title": "Nghĩa từ vựng",
    "question": "Từ 「食べる（たべる）」 có nghĩa là gì?",
    "options": ["Ăn", "Uống", "Ngủ", "Đi"],
    "correct_answer": "Ăn",
    "explanation": "「食べる」 nghĩa là ăn.",
    "full_sentence_jp": "朝ご飯を食べます。"
  }
]
```
*(Trường `image` là tùy chọn.)*

### 3. Ví dụ bài tập từ vựng (`exercise_examples.json`)
```json
[
  {
    "lesson": 1,
    "section": "Tên mục ví dụ",
    "items": [
      { "label": "Câu mẫu 1", "jp": "...", "vi": "..." }
    ]
  }
]
```

### 4. Bài tập ngữ pháp (`grammar_exercises.json`)
```json
[
  {
    "id": "n4_g01_pc_01",
    "lesson": 1,
    "section": "ポイントチェック",
    "title": "Tiêu đề ngắn điểm ngữ pháp",
    "question": "Câu hỏi có chỗ trống ［ 　 ］...",
    "options": ["A", "B", "C", "D"],
    "correct_answer": "A",
    "explanation": "Giải thích tiếng Việt.",
    "full_sentence_jp": "Câu hoàn chỉnh."
  }
]
```

### 5. Bảng tham khảo ngữ pháp (`grammar_reference.json`)
Hỗ trợ 2 dạng: bảng chia thể (`tableHeaders` + `tableRows`) hoặc đoạn mẫu (`jp` + `vi`):
```json
[
  {
    "id": "n4_ref_01",
    "lesson": 1,
    "category": "Bảng chia thể (活用表)",
    "title": "Tiêu đề bảng",
    "description": "Mô tả ngắn",
    "tableHeaders": ["Cột 1", "Cột 2"],
    "tableRows": [["...", "..."]]
  }
]
```

### 6. Kanji (`kanji.json`)
```json
[
  {
    "id": "n4_k_1",
    "stt": 1,
    "level": "N4",
    "kanji": "会",
    "topic_id": "2.1",
    "topic": "Tên chủ đề",
    "han_viet": "HỘI",
    "on_reading": "カイ / エ",
    "kun_reading": "あ.う",
    "meaning_vi": "gặp gỡ, hội họp",
    "dekiru_lesson": null,
    "examples": [
      { "word": "会社", "reading": "かいしゃ", "meaning": "Công ty" }
    ]
  }
]
```

## Khóa `localStorage` riêng theo từng bậc
- **N5:** `jpd133_vocab_status_v2`, `jpd133_vocab_direction_v1`, `jpd_kanji_n5_status_v1` *(giữ nguyên key cũ)*
- **N4:** `jpd_vocab_status_n4`, `jpd_vocab_direction_n4`, `jpd_kanji_status_n4`
- **N3:** `jpd_vocab_status_n3`, `jpd_vocab_direction_n3`, `jpd_kanji_status_n3`
