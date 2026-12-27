const fs = require('fs');
const path = require('path');

const { exercises58, reference58 } = require('./grammar_lessons_5_8.cjs');
const { exercises911, reference911 } = require('./grammar_lessons_9_11.cjs');

const assetsDir = path.join(__dirname, '..', 'src', 'assets', 'grammar');
const outExercisesPath = path.join(__dirname, '..', 'src', 'data', 'grammar_exercises.json');
const outReferencePath = path.join(__dirname, '..', 'src', 'data', 'grammar_reference.json');

const allExercises = [...exercises58, ...exercises911];
const allReference = [...reference58, ...reference911];

// Validate exercises
const ids = new Set();
const lessonCounts = {};
let imageCount = 0;

for (const ex of allExercises) {
  if (!ex.id || ids.has(ex.id)) {
    throw new Error(`Duplicate or missing exercise id: ${ex.id}`);
  }
  ids.add(ex.id);

  if (typeof ex.lesson !== 'number' || ex.lesson < 5 || ex.lesson > 11) {
    throw new Error(`Invalid lesson ${ex.lesson} on ${ex.id}`);
  }
  if (!Array.isArray(ex.options) || ex.options.length < 2) {
    throw new Error(`Invalid options on ${ex.id}`);
  }
  if (!ex.options.includes(ex.correct_answer)) {
    throw new Error(`correct_answer not found in options on ${ex.id}`);
  }
  if (new Set(ex.options).size !== ex.options.length) {
    throw new Error(`Duplicate options on ${ex.id}`);
  }
  if (ex.image) {
    const imgPath = path.join(assetsDir, ex.image);
    if (!fs.existsSync(imgPath)) {
      throw new Error(`Missing image ${ex.image} referenced by ${ex.id}`);
    }
    imageCount++;
  }
  lessonCounts[ex.lesson] = (lessonCounts[ex.lesson] || 0) + 1;
}

// Validate reference images
for (const ref of allReference) {
  if (ref.image) {
    const imgPath = path.join(assetsDir, ref.image);
    if (!fs.existsSync(imgPath)) {
      throw new Error(`Missing reference image ${ref.image} in ${ref.id}`);
    }
  }
}

fs.writeFileSync(outExercisesPath, JSON.stringify(allExercises, null, 2), 'utf8');
fs.writeFileSync(outReferencePath, JSON.stringify(allReference, null, 2), 'utf8');

console.log(`Built ${allExercises.length} grammar exercises (${imageCount} with images) and ${allReference.length} reference cards.`);
console.log('Per lesson counts:', lessonCounts);
