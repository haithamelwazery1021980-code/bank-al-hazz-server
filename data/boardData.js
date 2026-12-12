const BOARD_TILES = [
  // الضلع الأول (0 - 9)
  { id: 0, name: "نقطة الانطلاق (GO)", type: "GO" },
  { id: 1, name: "أسوان", type: "PROPERTY", group: "brown", price: 60, rent: [4, 20, 60, 180, 320, 450], houseCost: 50 },
  { id: 2, name: "صندوق المجتمع", type: "COMMUNITY_CHEST" },
  { id: 3, name: "الأقصر", type: "PROPERTY", group: "brown", price: 60, rent: [4, 20, 60, 180, 320, 450], houseCost: 50 },
  { id: 4, name: "ضريبة الدخل", type: "TAX", amount: 200 },
  { id: 5, name: "سكة حديد الشرق", type: "RAILROAD", price: 200, rent: [25, 50, 100, 200] },
  { id: 6, name: "تونس", type: "PROPERTY", group: "light_blue", price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { id: 7, name: "فرصة", type: "CHANCE" },
  { id: 8, name: "طرابلس", type: "PROPERTY", group: "light_blue", price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { id: 9, name: "الرباط", type: "PROPERTY", group: "light_blue", price: 120, rent: [8, 40, 100, 300, 450, 600], houseCost: 50 },

  // الضلع الثاني (10 - 19)
  { id: 10, name: "السجن / زيارة فقط", type: "JAIL" },
  { id: 11, name: "عمّان", type: "PROPERTY", group: "pink", price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { id: 12, name: "شركة الكهرباء العربية", type: "UTILITY", price: 150 },
  { id: 13, name: "بيروت", type: "PROPERTY", group: "pink", price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { id: 14, name: "الجزائر", type: "PROPERTY", group: "pink", price: 160, rent: [12, 60, 180, 500, 700, 900], houseCost: 100 },
  { id: 15, name: "ميناء البحر الأحمر", type: "RAILROAD", price: 200, rent: [25, 50, 100, 200] },
  { id: 16, name: "دمشق", type: "PROPERTY", group: "orange", price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { id: 17, name: "صندوق المجتمع", type: "COMMUNITY_CHEST" },
  { id: 18, name: "بغداد", type: "PROPERTY", group: "orange", price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { id: 19, name: "الإسكندرية", type: "PROPERTY", group: "orange", price: 200, rent: [16, 80, 220, 600, 800, 1000], houseCost: 100 },

  // الضلع الثالث (20 - 29)
  { id: 20, name: "استراحة مجانية", type: "FREE_PARKING" },
  { id: 21, name: "الكويت", type: "PROPERTY", group: "red", price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { id: 22, name: "فرصة", type: "CHANCE" },
  { id: 23, name: "المنامة", type: "PROPERTY", group: "red", price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { id: 24, name: "مسقط", type: "PROPERTY", group: "red", price: 240, rent: [20, 100, 300, 750, 925, 1100], houseCost: 150 },
  { id: 25, name: "قطار المغرب السريع", type: "RAILROAD", price: 200, rent: [25, 50, 100, 200] },
  { id: 26, name: "الدوحة", type: "PROPERTY", group: "yellow", price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { id: 27, name: "الرياض", type: "PROPERTY", group: "yellow", price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { id: 28, name: "مؤسسة المياه والطاقة", type: "UTILITY", price: 150 },
  { id: 29, name: "جدة", type: "PROPERTY", group: "yellow", price: 280, rent: [24, 120, 360, 850, 1025, 1200], houseCost: 150 },

  // الضلع الرابع (30 - 39)
  { id: 30, name: "اذهب إلى السجن", type: "GO_TO_JAIL" },
  { id: 31, name: "القدس", type: "PROPERTY", group: "green", price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { id: 32, name: "أبوظبي", type: "PROPERTY", group: "green", price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { id: 33, name: "صندوق المجتمع", type: "COMMUNITY_CHEST" },
  { id: 34, name: "دبي", type: "PROPERTY", group: "green", price: 320, rent: [28, 150, 450, 1000, 1200, 1400], houseCost: 200 },
  { id: 35, name: "مطار الخليج الدولي", type: "RAILROAD", price: 200, rent: [25, 50, 100, 200] },
  { id: 36, name: "فرصة", type: "CHANCE" },
  { id: 37, name: "القاهرة", type: "PROPERTY", group: "dark_blue", price: 350, rent: [35, 175, 500, 1100, 1300, 1500], houseCost: 200 },
  { id: 38, name: "ضريبة الرفاهية", type: "TAX", amount: 100 },
  { id: 39, name: "الدار البيضاء", type: "PROPERTY", group: "dark_blue", price: 400, rent: [50, 200, 600, 1400, 1700, 2000], houseCost: 200 }
];

module.exports = { BOARD_TILES };