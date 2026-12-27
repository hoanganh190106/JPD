const fs = require('fs');
const path = require('path');

const { lesson1Exercises, lesson2Exercises, lesson3Exercises } = require('./data_lessons_1_3.cjs');
const { lesson4Exercises, lesson5Exercises, lesson6Exercises, lesson7Exercises } = require('./data_lessons_4_7.cjs');
const { lesson8Exercises, lesson9Exercises, lesson10Exercises, lesson11Exercises } = require('./data_lessons_8_11.cjs');

const rawExercises = [
  ...lesson1Exercises,
  ...lesson2Exercises,
  ...lesson3Exercises,
  ...lesson4Exercises,
  ...lesson5Exercises,
  ...lesson6Exercises,
  ...lesson7Exercises,
  ...lesson8Exercises,
  ...lesson9Exercises,
  ...lesson10Exercises,
  ...lesson11Exercises
];

const imageGroups = [
  { ids: [101, 102, 103, 104, 105, 106], image: '/images/exercises/l1_s1_jobs.jpg' },
  { ids: [107, 108, 109], image: '/images/exercises/l1_s2_calendar.jpg' },
  { ids: [135, 136, 137, 138, 139, 140, 141, 142], image: '/images/exercises/l1_s3_hobbies.jpg' },

  { ids: [201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211], image: '/images/exercises/l2_s1_shopping.jpg' },
  { ids: [212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223], image: '/images/exercises/l2_s2_things.jpg' },
  { ids: [228, 229, 230], image: '/images/exercises/l2_s3_counters.jpg' },
  { ids: [231, 232, 233, 234], image: '/images/exercises/l2_s4_places.jpg' },
  { ids: [235, 236, 237, 238, 239, 240], image: '/images/exercises/l2_s5_worldmap.jpg' },

  { ids: [308, 309, 310, 311, 312, 313, 314, 315, 316, 317, 318, 319], image: '/images/exercises/l3_s1_nouns.jpg' },
  { ids: [334, 335, 336], image: '/images/exercises/l3_s2_seasons.jpg' },

  { ids: [401, 402, 403, 404, 405, 406, 407, 408, 409, 410, 411, 412], image: '/images/exercises/l4_s1_town_items.jpg' },
  { ids: [413, 414, 415, 416, 417, 418, 419, 420, 421, 422], image: '/images/exercises/l4_s2_nature_dir.jpg' },
  { ids: [423, 424, 425], image: '/images/exercises/l4_s3_degree.jpg' },
  { ids: [444, 445, 446, 447, 448, 449, 450, 451], image: '/images/exercises/l4_s4_my_town.jpg' },

  { ids: [501, 502, 503, 504, 505, 506, 507], image: '/images/exercises/l5_s1_verbs.jpg' },
  { ids: [522, 523, 524, 525, 526, 527, 528], image: '/images/exercises/l5_s2_places.jpg' },

  { ids: [604, 605, 606, 607], image: '/images/exercises/l6_s1_nouns.jpg' },
  { ids: [625, 626, 627], image: '/images/exercises/l6_s2_japanmap.jpg' },

  { ids: [701, 702, 703, 704, 705, 706, 707, 708, 709, 739, 740], image: '/images/exercises/l7_s1_room_items.jpg' },
  { ids: [710, 711, 712, 713, 714], image: '/images/exercises/l7_s2_town_map.jpg' },
  { ids: [721, 722, 723, 724], image: '/images/exercises/l7_s3_positions.jpg' },
  { ids: [734, 735], image: '/images/exercises/l7_s4_stationery.jpg' },

  { ids: [801, 802, 803, 804, 805, 806, 807], image: '/images/exercises/l8_s1_family.jpg' },
  { ids: [808, 809, 810, 811, 812, 813, 814, 815, 816, 817], image: '/images/exercises/l8_s2_adjectives.jpg' },
  { ids: [831, 832, 833, 834, 835, 836, 837], image: '/images/exercises/l8_s3_body.jpg' },

  { ids: [906, 907, 908, 909, 910], image: '/images/exercises/l9_s1_verbs.jpg' },
  { ids: [933, 934, 935], image: '/images/exercises/l9_s2_genres.jpg' },

  { ids: [1001, 1002, 1003], image: '/images/exercises/l10_s1_tour_items.jpg' },
  { ids: [1004, 1005, 1006, 1007, 1008, 1009, 1010, 1011], image: '/images/exercises/l10_s2_verbs.jpg' },
  { ids: [1012, 1013, 1014, 1015], image: '/images/exercises/l10_s3_map.jpg' },
  { ids: [1016, 1017, 1018], image: '/images/exercises/l10_s4_body_state.jpg' },
  { ids: [1028, 1029], image: '/images/exercises/l10_s5_station.jpg' },

  { ids: [1101, 1102, 1103, 1104, 1105, 1106, 1107, 1108, 1109], image: '/images/exercises/l11_s1_crossword.jpg' },
  { ids: [1110, 1111, 1112, 1113, 1114, 1115, 1116], image: '/images/exercises/l11_s2_nouns.jpg' },
  { ids: [1117, 1118, 1119, 1120, 1121, 1122], image: '/images/exercises/l11_s3_verbs.jpg' },
  { ids: [1133, 1134, 1135, 1136], image: '/images/exercises/l11_s4_morning.jpg' },
];

const imageById = new Map();
imageGroups.forEach(({ ids, image }) => {
  ids.forEach((id) => imageById.set(id, image));
});

const allExercises = rawExercises.map((ex) => {
  const image = imageById.get(ex.id);
  return image ? { ...ex, image } : ex;
});

console.log('WITH IMAGE COUNT:', allExercises.filter((e) => e.image).length);

console.log('--- EXERCISE COUNTS BY LESSON ---');
const counts = {};
allExercises.forEach(ex => {
  counts[ex.lesson] = (counts[ex.lesson] || 0) + 1;
});
console.log(counts);
console.log('TOTAL EXERCISES:', allExercises.length);

const outPath = path.join(__dirname, '..', 'src', 'data', 'vocab_exercises.json');
fs.writeFileSync(outPath, JSON.stringify(allExercises, null, 2), 'utf-8');
console.log('Successfully written to:', outPath);
