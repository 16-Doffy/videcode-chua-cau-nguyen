// Third's Office — Pre-built starter & showcase layouts inspired by the isometric studio diorama.
import {
  createEmptyState, paintRoomRect, placeFurniture, hireStaff,
  refreshAvailableContracts, acceptContract,
} from './sim.js';

/**
 * Default Showcase Office — matches the multi-room timber-glass diorama layout:
 * - Top peak: CEO Suite (walnut wood, executive desk, bookcase, world map, plants)
 * - Upper-left wing: Dev / Engineering Lab (dual-monitor desks, sprint whiteboard, server rack)
 * - Center hub: Reception & Lobby (curved reception desk, sofa lounge, phone booth, trophy stand)
 * - Upper-right wing: Meeting & Collaboration (long meeting table, 4K screen, team desks, safe)
 * - Lower-right wing: Sales & Marketing (workstations, bookcase, vending machine, plants)
 * - Lower-left alcove: Pantry & Coffee Lounge (coffee bar, fridge, greenery)
 * Leaves crisp outer white grid tiles around all four edges for easy expansion!
 */
export function buildShowcaseOffice({ admin = false } = {}) {
  const s = createEmptyState({ admin, companyName: 'Third’s Studio' });
  s.money = 9200;
  s.reputation = 55;
  s.mrr = 140;

  // 1. Rooms (102 floor tiles total, classic stepped architectural footprint with open South Lobby!)
  paintRoomRect(s, 3, 3, 6, 6, 'ceo', { free: true });         // 16 tiles (top peak)
  paintRoomRect(s, 3, 7, 6, 11, 'dev', { free: true });        // 20 tiles (left wing)
  paintRoomRect(s, 7, 7, 10, 11, 'reception', { free: true }); // 20 tiles (center front lobby facing Thuy Van!)
  paintRoomRect(s, 7, 3, 12, 6, 'meeting', { free: true });    // 24 tiles (right wing)
  paintRoomRect(s, 11, 8, 14, 11, 'sales', { free: true });    // 16 tiles (bottom-right)
  paintRoomRect(s, 4, 12, 6, 13, 'lounge', { free: true });    // 6 tiles (south-west pantry opening to patio)
  // Total: 102 tiles (leaves 18 tiles to reach the 120-tile expansion goal!)

  // 2. CEO Suite furniture (x:3..6, z:3..6)
  placeFurniture(s, 'potted_plant', 3, 3, 0, { free: true });
  placeFurniture(s, 'world_map', 4, 3, 0, { free: true });
  placeFurniture(s, 'bookcase', 5, 3, 0, { free: true });
  placeFurniture(s, 'bookcase', 6, 3, 0, { free: true });
  placeFurniture(s, 'ceo_desk', 4, 4, 0, { free: true });
  placeFurniture(s, 'floor_lamp', 3, 5, 0, { free: true });
  placeFurniture(s, 'potted_plant', 6, 6, 0, { free: true });

  // 3. Dev / Engineering Lab (x:3..6, z:7..11)
  placeFurniture(s, 'whiteboard', 3, 8, 1, { free: true });
  placeFurniture(s, 'filing_cabinet', 3, 10, 1, { free: true });
  placeFurniture(s, 'server_rack', 3, 11, 1, { free: true });
  placeFurniture(s, 'dev_station', 4, 7, 0, { free: true });
  placeFurniture(s, 'dev_station', 5, 7, 0, { free: true });
  placeFurniture(s, 'dev_station', 4, 10, 2, { free: true });
  placeFurniture(s, 'small_plant', 3, 7, 0, { free: true });

  // 4. Center Reception & Lobby (x:7..10, z:7..11) — grand clear aisle from South main doors (8..9, 11) to reception desk!
  placeFurniture(s, 'reception_desk', 7, 7, 0, { free: true });
  placeFurniture(s, 'trophy_stand', 10, 7, 0, { free: true });
  placeFurniture(s, 'lounge_sofa', 7, 9, 1, { free: true });
  placeFurniture(s, 'phone_booth', 10, 9, 0, { free: true });
  placeFurniture(s, 'potted_plant', 10, 11, 0, { free: true });

  // 5. Meeting & Collab Wing (x:7..12, z:3..6)
  placeFurniture(s, 'potted_plant', 7, 3, 0, { free: true });
  placeFurniture(s, 'tv_screen', 8, 3, 0, { free: true });
  placeFurniture(s, 'meeting_table', 8, 4, 0, { free: true });
  placeFurniture(s, 'sales_desk', 11, 3, 0, { free: true });
  placeFurniture(s, 'sales_desk', 11, 5, 2, { free: true });
  placeFurniture(s, 'filing_cabinet', 12, 6, 0, { free: true });
  placeFurniture(s, 'small_plant', 12, 3, 0, { free: true });

  // 6. Sales & Marketing Wing (x:11..14, z:8..11)
  placeFurniture(s, 'bookcase', 11, 8, 0, { free: true });
  placeFurniture(s, 'vending_machine', 14, 8, 0, { free: true });
  placeFurniture(s, 'sales_desk', 12, 9, 0, { free: true });
  placeFurniture(s, 'sales_desk', 13, 9, 0, { free: true });
  placeFurniture(s, 'potted_plant', 11, 11, 0, { free: true });
  placeFurniture(s, 'floor_lamp', 14, 11, 0, { free: true });

  // 7. Pantry & Coffee Lounge (x:4..6, z:12..13) — cozy alcove beside South-West outdoor coffee patio
  placeFurniture(s, 'coffee_bar', 4, 12, 0, { free: true });
  placeFurniture(s, 'office_fridge', 5, 12, 0, { free: true });
  placeFurniture(s, 'small_plant', 6, 13, 0, { free: true });

  // 8. Starter team (6 expressive Chibi staff with staggered autonomous interactions!)
  hireStaff(s, 'ceo', { free: true, name: 'Minh Khôi', level: 2, snapToDesk: true });
  hireStaff(s, 'dev', { free: true, name: 'Hoàng Nam', level: 1, snapToDesk: true });
  hireStaff(s, 'dev', { free: true, name: 'Thảo Vy', level: 1, snapToDesk: true });
  hireStaff(s, 'designer', { free: true, name: 'Gia Hân', level: 1, snapToDesk: true });
  hireStaff(s, 'sales', { free: true, name: 'Quốc Bảo', level: 1, snapToDesk: true });
  hireStaff(s, 'reception', { free: true, name: 'Khánh Linh', level: 1, snapToDesk: true });
  // Stagger first autonomous movements so the office feels alive right away!
  s.staff.forEach((st, i) => { st.autoActionTimer = 5 + i * 3.8; });

  // 9. Contracts: activate a mid-sized starter project at ~18% so live progress bars animate steadily
  refreshAvailableContracts(s);
  const starterOffer = s.availableContracts.find((c) => c.tier === 2) || s.availableContracts[0];
  if (starterOffer) {
    const res = acceptContract(s, starterOffer.uid);
    if (res.ok && res.project) {
      res.project.progress.code = Math.round(res.project.need.code * 0.22);
      res.project.progress.design = Math.round(res.project.need.design * 0.18);
      res.project.progress.marketing = Math.round(res.project.need.marketing * 0.16);
    }
  }
  s.toasts = [];
  s.popups = [];
  s.dirtyWorld = true;
  return s;
}

/**
 * Compact Startup Mode — start lean from a 6x6 starter studio and build up from scratch!
 */
export function buildStartupOffice({ admin = false } = {}) {
  const s = createEmptyState({ admin, companyName: 'Startup Khởi Nghiệp' });
  s.money = 6500;
  s.reputation = 15;
  s.mrr = 60;

  paintRoomRect(s, 6, 6, 10, 9, 'dev', { free: true });
  paintRoomRect(s, 6, 10, 10, 11, 'reception', { free: true });

  placeFurniture(s, 'dev_station', 7, 7, 0, { free: true });
  placeFurniture(s, 'sales_desk', 9, 7, 0, { free: true });
  placeFurniture(s, 'whiteboard', 6, 8, 1, { free: true });
  placeFurniture(s, 'coffee_bar', 6, 11, 2, { free: true });
  placeFurniture(s, 'potted_plant', 10, 11, 0, { free: true });

  hireStaff(s, 'dev', { free: true, name: 'Hoàng Nam', level: 1, snapToDesk: true });
  hireStaff(s, 'designer', { free: true, name: 'Gia Hân', level: 1, snapToDesk: true });

  refreshAvailableContracts(s);
  s.toasts = [];
  s.popups = [];
  s.dirtyWorld = true;
  return s;
}
