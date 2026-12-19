# pixelfx (vendored)

Pixel art effects by Patch and Hugo Duprez, MIT (LICENSE, NOTICE.md): https://github.com/patch-gg/pixelfx, upstream
commit 5294518. `src/` is copied untouched by `node scripts/vendor-pixelfx.js <clone> <commit>`, which also
writes `catalog.js` (lazy loaders by id). `entry.js` is ours: the effects the game imports eagerly.

Left out (they do not fit a zoo game): the sci-fi and transitions categories (full-screen wipes), and
projectiles/bullet-tracer, projectiles/muzzle-pistol, projectiles/muzzle-shotgun, projectiles/muzzle-smg, projectiles/rocket, projectiles/homing-missile, projectiles/laser-bolt, projectiles/plasma-shot, explosions/grenade, explosions/nuke, explosions/plasma-explosion, impacts/bullet-impact, moves/pistol-shots, moves/rocket-launcher, lightning/tesla-coil.
