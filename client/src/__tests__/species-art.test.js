// Every species the encyclopedia lists (zoo, Làng market, Chuồng Quý, Sổ Thú Hiếm, Linh Thú) has a drawn
// picture in species-art.js, so none falls back to its pixelated 3D model, which looks different; a Linh Thú may have
// its painting instead (public/duel/<id>.webp, the card duel's: where small pictures are asked, its model is shown).
const gameData = require('../../../shared/game-data');
const fs = require('fs');
const path = require('path');
const { speciesArtPixels } = require('../ui/species-art.js');

const ids = [...Object.keys(gameData.species), ...Object.keys(gameData.wildlife.species), ...Object.keys(gameData.spirits.species)
  .filter(id => speciesArtPixels(id) || !fs.existsSync(path.join(__dirname, '../../public/duel', `${id}.webp`)))];

test.each(ids)('%s has a drawn picture that fills its frame', id => {
  const px = speciesArtPixels(id);
  expect(px).not.toBeNull();
  expect(px).toHaveLength(32 * 32);
  const filled = px.filter(Boolean).length;
  expect(filled).toBeGreaterThan(32 * 32 * 0.2);
});
