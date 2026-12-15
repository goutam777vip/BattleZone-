import type { TournamentMap } from '../types/battlezone';

export const MEDIA_ASSETS = {
  heroArena: '/src/assets/images/hero_battlezone_arena_1797004092278.jpg',
  avatarCommander: '/src/assets/images/avatar_commander_esports_1797004092280.jpg',
  maps: {
    Bermuda: '/src/assets/images/map_bermuda_clash_1797004091279.jpg',
    Purgatory: '/src/assets/images/map_purgatory_valley_1797004091886.jpg',
    Kalahari: '/src/assets/images/map_kalahari_outpost_1797004092825.jpg',
    Nexterra: '/src/assets/images/hero_battlezone_arena_1797004092278.jpg',
  } as Record<TournamentMap, string>,
};

export function getMapImage(map: TournamentMap): string {
  return MEDIA_ASSETS.maps[map] || MEDIA_ASSETS.heroArena;
}
