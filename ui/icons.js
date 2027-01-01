// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import vesperaPortrait from '../assets/goth/vespera.png';
import gothEmblem from '../assets/goth/emblem.png';
import icon_ppsa58001 from '../assets/icons/ppsa58001.png';
import icon_ppsa58401 from '../assets/icons/ppsa58401.png';
import icon_ppsa77305 from '../assets/icons/ppsa77305.png';
import icon_ppsa99009 from '../assets/icons/ppsa99009.png';
import icon_ppsa99006 from '../assets/icons/ppsa99006.png';
import icon_ppsa99361 from '../assets/icons/ppsa99361.png';
import icon_ppsa99707 from '../assets/icons/ppsa99707.png';
import icon_ppsa99982 from '../assets/icons/ppsa99982.png';
import icon_ppsa99983 from '../assets/icons/ppsa99983.png';
import icon_ppsa99985 from '../assets/icons/ppsa99985.png';
import icon_ppsa99993 from '../assets/icons/ppsa99993.png';
import icon_ppsa50001 from '../assets/icons/ppsa50001.png';
import icon_ppsa28319 from '../assets/icons/ppsa28319.png';
import icon_ppsa99169 from '../assets/icons/ppsa99169.png';
import icon_ppsa98510 from '../assets/icons/ppsa98510.png';
import icon_ppsa06464 from '../assets/icons/ppsa06464.png';
import icon_ppsa97510 from '../assets/icons/ppsa97510.png';
import icon_ppsa51855 from '../assets/icons/ppsa51855.png';
import icon_ppsa98567 from '../assets/icons/ppsa98567.png';
import icon_ppsa68091 from '../assets/icons/ppsa68091.png';
import icon_ppsa85300 from '../assets/icons/ppsa85300.png';
import icon_ppsa99420 from '../assets/icons/ppsa99420.png';
import icon_ppsa99505 from '../assets/icons/ppsa99505.png';
import icon_ppsa66120 from '../assets/icons/ppsa66120.png';
import icon_ppsa01153 from '../assets/icons/ppsa01153.png';
import icon_ppsa17641 from '../assets/icons/ppsa17641.png';
import icon_ppsa47770 from '../assets/icons/ppsa47770.png';
import icon_ppsa47989 from '../assets/icons/ppsa47989.png';
import icon_ppsa99350 from '../assets/icons/ppsa99350.png';
import icon_ppsa99000 from '../assets/icons/ppsa99000.png';
import icon_ppsa92000 from '../assets/icons/ppsa92000.png';
import icon_ppsa99050 from '../assets/icons/ppsa99050.png';
import icon_ppsa98766 from '../assets/icons/ppsa98766.png';
import icon_ppsa69420 from '../assets/icons/ppsa69420.png';
import icon_ppsa99510 from '../assets/icons/ppsa99510.png';
import icon_lapy69432 from '../assets/icons/lapy69432.png';
import icon_ppsa99005 from '../assets/icons/ppsa99005.png';
import icon_shadowmountplus from '../assets/icons/shadowmountplus.png';
import icon_librepadps5 from '../assets/icons/librepadps5.png';
import icon_omnipad_ps5 from '../assets/icons/omnipad-ps5.png';
import icon_ps5_hwinfo from '../assets/icons/ps5-hwinfo.png';
import icon_ps5_devtools from '../assets/icons/ps5-devtools.png';

export const VESPERA_PORTRAIT = vesperaPortrait;
export const GOTH_EMBLEM = gothEmblem;
export const TITLE_ICONS = {
  "ppsa58001": icon_ppsa58001,
  "ppsa58401": icon_ppsa58401,
  "ppsa77305": icon_ppsa77305,
  "ppsa99009": icon_ppsa99009,
  "ppsa99006": icon_ppsa99006,
  "ppsa99361": icon_ppsa99361,
  "ppsa99707": icon_ppsa99707,
  "ppsa99982": icon_ppsa99982,
  "ppsa99983": icon_ppsa99983,
  "ppsa99985": icon_ppsa99985,
  "ppsa99993": icon_ppsa99993,
  "ppsa50001": icon_ppsa50001,
  "ppsa28319": icon_ppsa28319,
  "ppsa99169": icon_ppsa99169,
  "ppsa98510": icon_ppsa98510,
  "ppsa06464": icon_ppsa06464,
  "ppsa97510": icon_ppsa97510,
  "ppsa51855": icon_ppsa51855,
  "ppsa98567": icon_ppsa98567,
  "ppsa68091": icon_ppsa68091,
  "ppsa85300": icon_ppsa85300,
  "ppsa99420": icon_ppsa99420,
  "ppsa99505": icon_ppsa99505,
  "ppsa66120": icon_ppsa66120,
  "ppsa01153": icon_ppsa01153,
  "ppsa17641": icon_ppsa17641,
  "ppsa47770": icon_ppsa47770,
  "ppsa47989": icon_ppsa47989,
  "ppsa99350": icon_ppsa99350,
  "ppsa99000": icon_ppsa99000,
  "ppsa92000": icon_ppsa92000,
  "ppsa99050": icon_ppsa99050,
  "ppsa98766": icon_ppsa98766,
  "ppsa69420": icon_ppsa69420,
  "ppsa99510": icon_ppsa99510,
  "lapy69432": icon_lapy69432,
  "ppsa99005": icon_ppsa99005,
  "shadowmountplus": icon_shadowmountplus,
  "librepadps5": icon_librepadps5,
  "omnipad-ps5": icon_omnipad_ps5,
  "ps5-hwinfo": icon_ps5_hwinfo,
  "ps5-devtools": icon_ps5_devtools,
};

export function resolveTitleIcon(item) {
  if (!item) return gothEmblem;
  if (item.iconKey && TITLE_ICONS[item.iconKey]) return TITLE_ICONS[item.iconKey];
  if (item.id && TITLE_ICONS[item.id]) return TITLE_ICONS[item.id];
  if (item.iconUrl) return {uri: item.iconUrl};
  if (item.cover) return {uri: item.cover};
  return gothEmblem;
}
