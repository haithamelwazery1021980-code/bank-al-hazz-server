const { BOARD_TILES } = require("../data/boardData");

const CHANCE_CARDS = [
  {
    id: "C1",
    text: "رحلة ثقافية إلى القدس! تقدّم مباشرة إلى خانة القدس — وإذا مررت بنقطة الانطلاق فاقبض 200.",
    action: { type: "MOVE_TO", targetTileId: 31, passGoBonus: 200 },
  },
  {
    id: "C2",
    text: "انطلاق سريع نحو القاهرة! تقدّم إلى خانة القاهرة — وإذا مررت بنقطة الانطلاق فاقبض 200.",
    action: { type: "MOVE_TO", targetTileId: 37, passGoBonus: 200 },
  },
  {
    id: "C3",
    text: "تقدّم إلى نقطة الانطلاق (GO) واقبض 200.",
    action: { type: "MOVE_TO", targetTileId: 0, passGoBonus: 200 },
  },
  {
    id: "C4",
    text: "توجّه إلى أقرب محطة مواصلات؛ وإن كانت مملوكة لغيرك فادفع ضعف الإيجار المعتاد.",
    action: { type: "NEAREST_RAILROAD", rentMultiplier: 2 },
  },
  {
    id: "C5",
    text: "أرباح استثمار إقليمي: البنك يمنحك 150.",
    action: { type: "CASH", amount: 150 },
  },
  {
    id: "C6",
    text: "غرامة سرعة على الطريق السريع: ادفع 50 للبنك.",
    action: { type: "CASH", amount: -50 },
  },
  {
    id: "C7",
    text: "تراجع 3 خانات للخلف بسبب ازدحام مفاجئ.",
    action: { type: "MOVE_STEPS", steps: -3 },
  },
  {
    id: "C8",
    text: "مخالفة إدارية مباشرة: انتقل إلى السجن ولا تقبض 200.",
    action: { type: "GO_TO_JAIL" },
  },
];

const COMMUNITY_CHEST_CARDS = [
  {
    id: "CC1",
    text: "عودة إلى نقطة الانطلاق (GO) لبدء دورة جديدة — اقبض 200.",
    action: { type: "MOVE_TO", targetTileId: 0, passGoBonus: 200 },
  },
  {
    id: "CC2",
    text: "منحة دعم مشاريع في الإسكندرية والمدن: البنك يصرف لك 200.",
    action: { type: "CASH", amount: 200 },
  },
  {
    id: "CC3",
    text: "عائدات مهرجان سينمائي ومسرحي: اقبض 100.",
    action: { type: "CASH", amount: 100 },
  },
  {
    id: "CC4",
    text: "دعوة عشاء خيري مع اللاعبين: اقبض 50 من كل لاعب نشط.",
    action: { type: "COLLECT_FROM_OTHERS", amount: 50 },
  },
  {
    id: "CC5",
    text: "رسوم صيانة وخدمات بلدية: ادفع 100 للبنك.",
    action: { type: "CASH", amount: -100 },
  },
  {
    id: "CC6",
    text: "استرداد ضريبي مستحق: اقبض 75.",
    action: { type: "CASH", amount: 75 },
  },
  {
    id: "CC7",
    text: "أمر قضائي بدخول السجن فوراً دون المرور بنقطة الانطلاق.",
    action: { type: "GO_TO_JAIL" },
  },
];

class GameRoom {
  constructor(roomId, io, settings = {}) {
    this.roomId = roomId;
    this.io = io;
    this.maxPlayers = settings.maxPlayers || 4;
    this.players = [];
    this.ownership = {};
    this.currentTurnIndex = 0;
    this.phase = "LOBBY";
    this.doublesCount = 0;
    this.winnerId = null;

    this.chanceDeck = this.shuffleDeck(CHANCE_CARDS);
    this.communityDeck = this.shuffleDeck(COMMUNITY_CHEST_CARDS);
    this.lastCard = null;

    this.auction = null;
    this.auctionTimer = null;
    this.pendingTrade = null;
  }

  shuffleDeck(cards) {
    const copy = [...cards];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  drawCard(deckType) {
    if (deckType === "CHANCE") {
      if (this.chanceDeck.length === 0) this.chanceDeck = this.shuffleDeck(CHANCE_CARDS);
      const card = this.chanceDeck.shift();
      this.chanceDeck.push(card);
      return card;
    }

    if (this.communityDeck.length === 0) this.communityDeck = this.shuffleDeck(COMMUNITY_CHEST_CARDS);
    const card = this.communityDeck.shift();
    this.communityDeck.push(card);
    return card;
  }

  addPlayer(socketId, name) {
    if (this.phase !== "LOBBY" || this.players.length >= this.maxPlayers) {
      return { error: "الغرفة ممتلئة أو المباراة بدأت بالفعل" };
    }
    const player = {
      id: socketId,
      name,
      cash: 1500,
      position: 0,
      inJail: false,
      jailTurns: 0,
      properties: [],
      isBankrupt: false,
    };
    this.players.push(player);
    this.broadcastState("انضم لاعب جديد إلى الغرفة");
    return { success: true, player };
  }

  startGame() {
    if (this.players.length < 2) return;
    this.phase = "WAITING_FOR_ROLL";
    this.currentTurnIndex = 0;
    this.winnerId = null;
    this.lastCard = null;
    this.chanceDeck = this.shuffleDeck(CHANCE_CARDS);
    this.communityDeck = this.shuffleDeck(COMMUNITY_CHEST_CARDS);
    this.broadcastState("بدأت المباراة! دور اللاعب الأول لرمي النرد.");
  }

  getCurrentPlayer() {
    return this.players[this.currentTurnIndex];
  }

  getActivePlayers() {
    return this.players.filter((p) => !p.isBankrupt);
  }

  checkGameOver() {
    const active = this.getActivePlayers();
    if (active.length === 1 && this.phase !== "LOBBY") {
      this.winnerId = active[0].id;
      this.phase = "GAME_OVER";
      clearInterval(this.auctionTimer);
      this.auction = null;
      this.pendingTrade = null;
      return active[0];
    }
    return null;
  }

  handleBankruptcy(bankruptPlayer, creditorPlayer = null) {
    if (!bankruptPlayer || bankruptPlayer.isBankrupt) return;

    bankruptPlayer.isBankrupt = true;
    bankruptPlayer.inJail = false;
    bankruptPlayer.jailTurns = 0;

    if (
      this.pendingTrade &&
      (this.pendingTrade.proposerId === bankruptPlayer.id || this.pendingTrade.targetId === bankruptPlayer.id)
    ) {
      this.pendingTrade = null;
    }

    const ownedTileIds = [...bankruptPlayer.properties];

    if (creditorPlayer && !creditorPlayer.isBankrupt) {
      const remainingCash = Math.max(0, bankruptPlayer.cash);
      creditorPlayer.cash += remainingCash;
      bankruptPlayer.cash = 0;

      for (const tileId of ownedTileIds) {
        const rec = this.ownership[tileId];
        if (rec) {
          rec.ownerId = creditorPlayer.id;
          if (!creditorPlayer.properties.includes(tileId)) {
            creditorPlayer.properties.push(tileId);
          }
        }
      }
      bankruptPlayer.properties = [];

      const winner = this.checkGameOver();
      if (winner) {
        this.broadcastState(
          `أُعلن إفلاس ${bankruptPlayer.name} وانتقلت ممتلكاته إلى ${creditorPlayer.name} — وفاز ${winner.name} بالمباراة!`
        );
      } else {
        this.broadcastState(
          `أُعلن إفلاس ${bankruptPlayer.name} وانتقلت أمواله المتبقية وعقاراته (${ownedTileIds.length}) إلى ${creditorPlayer.name}.`
        );
      }
    } else {
      bankruptPlayer.cash = 0;
      for (const tileId of ownedTileIds) {
        delete this.ownership[tileId];
      }
      bankruptPlayer.properties = [];

      const winner = this.checkGameOver();
      if (winner) {
        this.broadcastState(
          `أُعلن إفلاس ${bankruptPlayer.name} وعادت عقاراته للبنك — وفاز ${winner.name} بالمباراة!`
        );
      } else {
        this.broadcastState(
          `أُعلن إفلاس ${bankruptPlayer.name} وعادت جميع عقاراته (${ownedTileIds.length}) إلى البنك.`
        );
      }
    }

    if (this.phase !== "GAME_OVER" && this.getCurrentPlayer()?.id === bankruptPlayer.id) {
      this.phase = "END_TURN";
    }
  }

  hasCompleteColorGroup(playerId, groupName) {
    if (!groupName) return false;
    const groupTiles = BOARD_TILES.filter((t) => t.type === "PROPERTY" && t.group === groupName);
    if (groupTiles.length === 0) return false;

    return groupTiles.every((tile) => {
      const rec = this.ownership[tile.id];
      return rec && rec.ownerId === playerId && !rec.mortgaged;
    });
  }

  groupHasBuildings(playerId, groupName) {
    if (!groupName) return false;
    const groupTiles = BOARD_TILES.filter((t) => t.type === "PROPERTY" && t.group === groupName);
    return groupTiles.some((tile) => {
      const rec = this.ownership[tile.id];
      return rec && rec.ownerId === playerId && (rec.houses || 0) > 0;
    });
  }

  mortgageProperty(socketId, tileId) {
    const player = this.players.find((p) => p.id === socketId && !p.isBankrupt);
    if (!player || ["AUCTION", "GAME_OVER"].includes(this.phase)) {
      return { error: "لا يمكن الرهن في هذه المرحلة" };
    }

    const tile = BOARD_TILES.find((t) => t.id === tileId);
    if (!tile || !tile.price) return { error: "هذا العقار غير قابل للرهن" };

    const record = this.ownership[tile.id];
    if (!record || record.ownerId !== player.id) {
      return { error: "لا تملك هذه الخانة" };
    }
    if (record.mortgaged) {
      return { error: "هذه الخانة مرهونة بالفعل" };
    }
    if ((record.houses || 0) > 0 || (tile.group && this.groupHasBuildings(player.id, tile.group))) {
      return { error: "يجب بيع المنازل أو الفنادق في المجموعة أولاً قبل رهن العقار" };
    }

    const mortgageValue = Math.floor(tile.price / 2);
    record.mortgaged = true;
    player.cash += mortgageValue;

    this.broadcastState(`${player.name} رهن ${tile.name} وحصل على ${mortgageValue}`);
    return { success: true, mortgageValue };
  }

  unmortgageProperty(socketId, tileId) {
    const player = this.players.find((p) => p.id === socketId && !p.isBankrupt);
    if (!player || ["AUCTION", "GAME_OVER"].includes(this.phase)) {
      return { error: "لا يمكن فك الرهن في هذه المرحلة" };
    }

    const tile = BOARD_TILES.find((t) => t.id === tileId);
    if (!tile || !tile.price) return { error: "هذا العقار غير صالح" };

    const record = this.ownership[tile.id];
    if (!record || record.ownerId !== player.id) {
      return { error: "لا تملك هذه الخانة" };
    }
    if (!record.mortgaged) {
      return { error: "هذه الخانة غير مرهونة" };
    }

    const baseMortgage = Math.floor(tile.price / 2);
    const totalCost = Math.ceil(baseMortgage * 1.1);
    if (player.cash < totalCost) {
      return { error: `تحتاج إلى ${totalCost} لفك رهن ${tile.name}` };
    }

    player.cash -= totalCost;
    record.mortgaged = false;

    this.broadcastState(`${player.name} فك رهن ${tile.name} مقابل ${totalCost}`);
    return { success: true, cost: totalCost };
  }

  proposeTrade(socketId, offer = {}) {
    if (["AUCTION", "GAME_OVER"].includes(this.phase)) {
      return { error: "لا يمكن إجراء مقايضة في هذه المرحلة" };
    }
    if (this.pendingTrade) {
      return { error: "يوجد عرض مقايضة معلق بالفعل؛ يجب الرد عليه أولاً" };
    }

    const proposer = this.players.find((p) => p.id === socketId && !p.isBankrupt);
    const target = this.players.find((p) => p.id === offer.targetPlayerId && !p.isBankrupt);
    if (!proposer || !target || proposer.id === target.id) {
      return { error: "الطرف الآخر غير صالح للمقايضة" };
    }

    const offeredTileIds = Array.isArray(offer.offeredTileIds) ? [...new Set(offer.offeredTileIds)] : [];
    const requestedTileIds = Array.isArray(offer.requestedTileIds) ? [...new Set(offer.requestedTileIds)] : [];
    const offeredCash = Math.max(0, Math.floor(Number(offer.offeredCash) || 0));
    const requestedCash = Math.max(0, Math.floor(Number(offer.requestedCash) || 0));

    if (proposer.cash < offeredCash) {
      return { error: "رصيدك النقدي غير كافٍ للعرض المقدم" };
    }
    if (target.cash < requestedCash) {
      return { error: "رصيد الطرف الآخر غير كافٍ للمبلغ المطلوب" };
    }

    for (const tileId of offeredTileIds) {
      const rec = this.ownership[tileId];
      const tile = BOARD_TILES.find((t) => t.id === tileId);
      if (!rec || rec.ownerId !== proposer.id) {
        return { error: "أحد العقارات المعروضة لا تملكه" };
      }
      if ((rec.houses || 0) > 0 || (tile?.group && this.groupHasBuildings(proposer.id, tile.group))) {
        return { error: "لا يمكن مقايضة عقار ضمن مجموعة بها مبانٍ" };
      }
    }

    for (const tileId of requestedTileIds) {
      const rec = this.ownership[tileId];
      const tile = BOARD_TILES.find((t) => t.id === tileId);
      if (!rec || rec.ownerId !== target.id) {
        return { error: "أحد العقارات المطلوبة لا يملكها الطرف الآخر" };
      }
      if ((rec.houses || 0) > 0 || (tile?.group && this.groupHasBuildings(target.id, tile.group))) {
        return { error: "لا يمكن مقايضة عقار ضمن مجموعة بها مبانٍ" };
      }
    }

    this.pendingTrade = {
      id: Date.now().toString(36),
      proposerId: proposer.id,
      proposerName: proposer.name,
      targetId: target.id,
      targetName: target.name,
      offeredTileIds,
      requestedTileIds,
      offeredCash,
      requestedCash,
    };

    this.broadcastState(`${proposer.name} قدّم عرض مقايضة إلى ${target.name}`);
    return { success: true, trade: this.pendingTrade };
  }

  respondTrade(socketId, accept) {
    if (!this.pendingTrade) {
      return { error: "لا يوجد عرض مقايضة معلق" };
    }

    const trade = this.pendingTrade;
    if (trade.targetId !== socketId) {
      return { error: "فقط الطرف المستهدف يمكنه الرد على عرض المقايضة" };
    }

    const proposer = this.players.find((p) => p.id === trade.proposerId && !p.isBankrupt);
    const target = this.players.find((p) => p.id === trade.targetId && !p.isBankrupt);

    if (!accept) {
      this.pendingTrade = null;
      this.broadcastState(`${target ? target.name : "اللاعب"} رفض عرض المقايضة من ${trade.proposerName}`);
      return { success: true, accepted: false };
    }

    if (!proposer || !target || proposer.cash < trade.offeredCash || target.cash < trade.requestedCash) {
      this.pendingTrade = null;
      this.broadcastState("تعذّر إتمام المقايضة لعدم كفاية الرصيد النقدي");
      return { error: "الرصيد النقدي غير كافٍ لإتمام المقايضة" };
    }

    const allOfferedValid = trade.offeredTileIds.every((id) => this.ownership[id]?.ownerId === proposer.id);
    const allRequestedValid = trade.requestedTileIds.every((id) => this.ownership[id]?.ownerId === target.id);
    if (!allOfferedValid || !allRequestedValid) {
      this.pendingTrade = null;
      return { error: "تغيّرت ملكية أحد العقارات قبل إتمام المقايضة" };
    }

    proposer.cash = proposer.cash - trade.offeredCash + trade.requestedCash;
    target.cash = target.cash - trade.requestedCash + trade.offeredCash;

    for (const tileId of trade.offeredTileIds) {
      this.ownership[tileId].ownerId = target.id;
      proposer.properties = proposer.properties.filter((id) => id !== tileId);
      if (!target.properties.includes(tileId)) target.properties.push(tileId);
    }

    for (const tileId of trade.requestedTileIds) {
      this.ownership[tileId].ownerId = proposer.id;
      target.properties = target.properties.filter((id) => id !== tileId);
      if (!proposer.properties.includes(tileId)) proposer.properties.push(tileId);
    }

    this.pendingTrade = null;
    this.broadcastState(`تمت المقايضة بنجاح بين ${proposer.name} و${target.name}!`);
    return { success: true, accepted: true };
  }

  buildHouse(socketId, tileId) {
    const player = this.players.find((p) => p.id === socketId && !p.isBankrupt);
    if (!player || ["AUCTION", "GAME_OVER"].includes(this.phase)) {
      return { error: "لا يمكن البناء في هذه المرحلة" };
    }

    const tile = BOARD_TILES.find((t) => t.id === tileId && t.type === "PROPERTY");
    if (!tile) return { error: "الخانة غير صالحة للبناء" };

    const record = this.ownership[tile.id];
    if (!record || record.ownerId !== player.id || record.mortgaged) {
      return { error: "لا تملك هذه المدينة أو أنها مرهونة" };
    }

    if (!this.hasCompleteColorGroup(player.id, tile.group)) {
      return { error: "يجب امتلاك جميع مدن المجموعة اللونية (غير المرهونة) أولاً قبل البناء" };
    }

    const currentHouses = record.houses || 0;
    if (currentHouses >= 5) {
      return { error: "هذه المدينة وصلت بالفعل إلى الحد الأقصى (فندق)" };
    }

    const groupTiles = BOARD_TILES.filter((t) => t.type === "PROPERTY" && t.group === tile.group);
    const minHousesInGroup = Math.min(...groupTiles.map((t) => this.ownership[t.id]?.houses || 0));

    if (currentHouses > minHousesInGroup) {
      return { error: "يجب بناء المنازل بالتساوي بين مدن المجموعة اللونية أولاً" };
    }

    const cost = tile.houseCost || 100;
    if (player.cash < cost) {
      return { error: "رصيدك النقدي غير كافٍ لإتمام البناء" };
    }

    player.cash -= cost;
    record.houses = currentHouses + 1;

    const unitLabel = record.houses === 5 ? "فندقاً" : `منزلاً (المجموع: ${record.houses})`;
    this.broadcastState(`${player.name} بنى ${unitLabel} في ${tile.name} بتكلفة ${cost}`);
    return { success: true, houses: record.houses };
  }

  sellHouse(socketId, tileId) {
    const player = this.players.find((p) => p.id === socketId && !p.isBankrupt);
    if (!player || ["AUCTION", "GAME_OVER"].includes(this.phase)) {
      return { error: "لا يمكن بيع المباني في هذه المرحلة" };
    }

    const tile = BOARD_TILES.find((t) => t.id === tileId && t.type === "PROPERTY");
    if (!tile) return { error: "الخانة غير صالحة" };

    const record = this.ownership[tile.id];
    if (!record || record.ownerId !== player.id || (record.houses || 0) <= 0) {
      return { error: "لا توجد مبانٍ لبيعها في هذه المدينة" };
    }

    const groupTiles = BOARD_TILES.filter((t) => t.type === "PROPERTY" && t.group === tile.group);
    const maxHousesInGroup = Math.max(...groupTiles.map((t) => this.ownership[t.id]?.houses || 0));

    if ((record.houses || 0) < maxHousesInGroup) {
      return { error: "يجب بيع المباني بالتساوي من المدن الأعلى بناءً أولاً" };
    }

    const refund = Math.floor((tile.houseCost || 100) / 2);
    record.houses -= 1;
    player.cash += refund;

    const unitLabel = record.houses === 4 ? "فندقاً" : "منزلاً";
    this.broadcastState(`${player.name} باع ${unitLabel} في ${tile.name} للبنك مقابل ${refund}`);
    return { success: true, houses: record.houses };
  }

  payJailFine(socketId) {
    const player = this.getCurrentPlayer();
    if (!player || player.id !== socketId || !player.inJail || player.isBankrupt) return;
    if (this.phase !== "WAITING_FOR_ROLL") return;

    if (player.cash < 50) {
      this.broadcastState(`${player.name} لا يملك رصيداً كافياً لدفع كفالة السجن (50).`);
      return;
    }

    player.cash -= 50;
    player.inJail = false;
    player.jailTurns = 0;
    this.doublesCount = 0;
    this.phase = "WAITING_FOR_ROLL";

    this.broadcastState(`${player.name} دفع كفالة 50 وخرج من السجن! يمكنه الآن رمي النرد.`);
  }

  calculateRent(tile, record, diceTotal, multiplierOverride = 1) {
    if (tile.type === "PROPERTY") {
      const housesCount = record.houses || 0;
      const baseRent = tile.rent[housesCount] || tile.rent[0];
      if (housesCount === 0 && this.hasCompleteColorGroup(record.ownerId, tile.group)) {
        return baseRent * 2 * multiplierOverride;
      }
      return baseRent * multiplierOverride;
    }

    if (tile.type === "RAILROAD") {
      const railroadIds = BOARD_TILES.filter((t) => t.type === "RAILROAD").map((t) => t.id);
      const ownedCount = railroadIds.filter(
        (id) => this.ownership[id] && this.ownership[id].ownerId === record.ownerId && !this.ownership[id].mortgaged
      ).length;
      const index = Math.max(0, Math.min(ownedCount - 1, 3));
      const baseRailRent = tile.rent ? tile.rent[index] : 25 * Math.pow(2, index);
      return baseRailRent * multiplierOverride;
    }

    if (tile.type === "UTILITY") {
      const utilityIds = BOARD_TILES.filter((t) => t.type === "UTILITY").map((t) => t.id);
      const ownedCount = utilityIds.filter(
        (id) => this.ownership[id] && this.ownership[id].ownerId === record.ownerId && !this.ownership[id].mortgaged
      ).length;
      const multiplier = ownedCount >= 2 ? 10 : 4;
      return diceTotal * multiplier * multiplierOverride;
    }

    return 0;
  }

  movePlayer(player, steps, passGoBonus = 200) {
    const oldPos = player.position;
    if (steps >= 0) {
      const newPos = (oldPos + steps) % 40;
      if (newPos < oldPos && passGoBonus > 0) {
        player.cash += passGoBonus;
      }
      player.position = newPos;
    } else {
      player.position = (oldPos + steps + 40) % 40;
    }
  }

  movePlayerToTile(player, targetTileId, passGoBonus = 200) {
    const oldPos = player.position;
    if (targetTileId !== 0 && targetTileId < oldPos && passGoBonus > 0) {
      player.cash += passGoBonus;
    }
    player.position = targetTileId;
  }

  handleCardDraw(player, deckType, isDoubles, diceInfo, prefixMessage = "") {
    const card = this.drawCard(deckType);
    const deckLabel = deckType === "CHANCE" ? "بطاقة فرصة" : "بطاقة صندوق المجتمع";
    this.lastCard = { deckType, deckLabel, id: card.id, text: card.text };

    const act = card.action;
    const cardSummary = `${prefixMessage}${player.name} سحب ${deckLabel}: «${card.text}» `;

    if (act.type === "CASH") {
      if (act.amount >= 0) {
        player.cash += act.amount;
        this.broadcastState(`${cardSummary}`, { ...diceInfo, lastCard: this.lastCard });
      } else {
        const penalty = Math.abs(act.amount);
        if (player.cash < penalty) {
          this.handleBankruptcy(player, null);
          return;
        }
        player.cash -= penalty;
        this.broadcastState(`${cardSummary}`, { ...diceInfo, lastCard: this.lastCard });
      }
      this.finishActionPhase(isDoubles);
      return;
    }

    if (act.type === "COLLECT_FROM_OTHERS") {
      const others = this.players.filter((p) => p.id !== player.id && !p.isBankrupt);
      for (const other of others) {
        if (other.cash < act.amount) {
          this.handleBankruptcy(other, player);
          if (this.phase === "GAME_OVER") return;
        } else {
          other.cash -= act.amount;
          player.cash += act.amount;
        }
      }
      this.broadcastState(`${cardSummary}`, { ...diceInfo, lastCard: this.lastCard });
      this.finishActionPhase(isDoubles);
      return;
    }

    if (act.type === "GO_TO_JAIL") {
      this.sendToJail(player);
      this.broadcastState(`${cardSummary}`, { ...diceInfo, lastCard: this.lastCard });
      return;
    }

    if (act.type === "MOVE_TO") {
      this.movePlayerToTile(player, act.targetTileId, act.passGoBonus || 0);
      this.handleTileLanding(player, 0, isDoubles, diceInfo, cardSummary, 1, true);
      return;
    }

    if (act.type === "MOVE_STEPS") {
      this.movePlayer(player, act.steps, 0);
      this.handleTileLanding(player, 0, isDoubles, diceInfo, cardSummary, 1, true);
      return;
    }

    if (act.type === "NEAREST_RAILROAD") {
      const railroadIds = BOARD_TILES.filter((t) => t.type === "RAILROAD").map((t) => t.id);
      let nearestId = railroadIds[0];
      let minSteps = 40;
      for (const rId of railroadIds) {
        const steps = (rId - player.position + 40) % 40;
        if (steps > 0 && steps < minSteps) {
          minSteps = steps;
          nearestId = rId;
        }
      }
      this.movePlayerToTile(player, nearestId, 200);
      this.handleTileLanding(player, 0, isDoubles, diceInfo, cardSummary, act.rentMultiplier || 1, true);
    }
  }

  rollDice(socketId) {
    const player = this.getCurrentPlayer();
    if (!player || player.id !== socketId || this.phase !== "WAITING_FOR_ROLL" || player.isBankrupt) {
      return;
    }

    const die1 = Math.floor(Math.random() * 6) + 1;
    const die2 = Math.floor(Math.random() * 6) + 1;
    const total = die1 + die2;
    const isDoubles = die1 === die2;

    if (player.inJail) {
      player.jailTurns += 1;

      if (isDoubles) {
        player.inJail = false;
        player.jailTurns = 0;
        this.doublesCount = 0;
        this.movePlayer(player, total);
        this.handleTileLanding(player, total, false, { die1, die2 }, `${player.name} رمى مزدوجاً وخرج من السجن! `);
        return;
      }

      if (player.jailTurns >= 3) {
        if (player.cash < 50) {
          this.handleBankruptcy(player, null);
          return;
        }

        player.cash -= 50;
        player.inJail = false;
        player.jailTurns = 0;
        this.doublesCount = 0;
        this.movePlayer(player, total);
        this.handleTileLanding(
          player,
          total,
          false,
          { die1, die2 },
          `${player.name} استنفد 3 محاولات ودفع كفالة 50 للخروج والتحرك. `
        );
        return;
      }

      this.phase = "END_TURN";
      this.broadcastState(
        `${player.name} لم يأتِ برقم مزدوج (المحاولة ${player.jailTurns} من 3) وبقي في السجن.`,
        { die1, die2 }
      );
      return;
    }

    if (isDoubles) {
      this.doublesCount += 1;
      if (this.doublesCount === 3) {
        this.sendToJail(player);
        this.broadcastState(`${player.name} رمى 3 مزدوجات متتالية وانتقل إلى السجن!`, { die1, die2 });
        return;
      }
    } else {
      this.doublesCount = 0;
    }

    this.movePlayer(player, total);
    this.handleTileLanding(player, total, isDoubles, { die1, die2 });
  }

  handleTileLanding(
    player,
    diceTotal,
    isDoubles,
    diceInfo,
    prefixMessage = "",
    rentMultiplier = 1,
    fromCard = false
  ) {
    const tile = BOARD_TILES.find((t) => t.id === player.position) || { name: "خانة", type: "SAFE" };

    if (tile.type === "GO_TO_JAIL" || tile.id === 30) {
      this.sendToJail(player);
      this.broadcastState(`${prefixMessage}${player.name} وقف على خانة «اذهب إلى السجن» وتم نقله إلى السجن!`, diceInfo);
      return;
    }

    if (!fromCard && (tile.type === "CHANCE" || tile.type === "COMMUNITY_CHEST")) {
      this.handleCardDraw(player, tile.type, isDoubles, diceInfo, prefixMessage);
      return;
    }

    if (tile.type === "PROPERTY" || tile.type === "RAILROAD" || tile.type === "UTILITY") {
      const record = this.ownership[tile.id];

      if (!record) {
        this.phase = "ACTION_DECISION";
        this.broadcastState(
          `${prefixMessage}${player.name} وصل إلى ${tile.name} (السعر: ${tile.price}). اختر الشراء، أو التخطي، أو الطرح للمزاد.`,
          { ...diceInfo, lastCard: this.lastCard }
        );
        return;
      } else if (record.ownerId !== player.id && !record.mortgaged) {
        const owner = this.players.find((p) => p.id === record.ownerId);
        const rentAmount = this.calculateRent(tile, record, diceTotal, rentMultiplier);
        if (owner && !owner.isBankrupt) {
          this.transferMoney(player, owner, rentAmount);
          if (player.isBankrupt || this.phase === "GAME_OVER") return;
          this.broadcastState(
            `${prefixMessage}${player.name} دفع إيجار ${rentAmount} لـ ${owner.name} في ${tile.name}`,
            { ...diceInfo, lastCard: this.lastCard }
          );
        }
      } else {
        this.broadcastState(`${prefixMessage}${player.name} وصل إلى ${tile.name}.`, {
          ...diceInfo,
          lastCard: this.lastCard,
        });
      }
    } else if (tile.type === "TAX") {
      if (player.cash < tile.amount) {
        this.handleBankruptcy(player, null);
        return;
      }
      player.cash -= tile.amount;
      this.broadcastState(`${prefixMessage}${player.name} دفع ضريبة بقيمة ${tile.amount}`, {
        ...diceInfo,
        lastCard: this.lastCard,
      });
    } else {
      this.broadcastState(`${prefixMessage}${player.name} وصل إلى ${tile.name}.`, {
        ...diceInfo,
        lastCard: this.lastCard,
      });
    }

    this.finishActionPhase(isDoubles);
  }

  buyProperty(socketId) {
    const player = this.getCurrentPlayer();
    if (!player || player.id !== socketId || this.phase !== "ACTION_DECISION") return;

    const tile = BOARD_TILES.find((t) => t.id === player.position);
    if (!tile || !["PROPERTY", "RAILROAD", "UTILITY"].includes(tile.type)) return;
    if (this.ownership[tile.id] || player.cash < tile.price) return;

    player.cash -= tile.price;
    player.properties.push(tile.id);
    this.ownership[tile.id] = { ownerId: player.id, houses: 0, mortgaged: false };

    this.broadcastState(`${player.name} اشترى ${tile.name} مقابل ${tile.price}!`);
    this.finishActionPhase(this.doublesCount > 0);
  }

  skipAction(socketId) {
    const player = this.getCurrentPlayer();
    if (!player || player.id !== socketId || this.phase !== "ACTION_DECISION") return;

    const tile = BOARD_TILES.find((t) => t.id === player.position);
    this.broadcastState(`${player.name} تخطّى شراء ${tile ? tile.name : "العقار"} دون مزاد.`);
    this.finishActionPhase(this.doublesCount > 0);
  }

  startAuction(socketId) {
    const player = this.getCurrentPlayer();
    if (!player || player.id !== socketId || this.phase !== "ACTION_DECISION") return;

    const tile = BOARD_TILES.find((t) => t.id === player.position);
    if (!tile) return;

    this.phase = "AUCTION";
    this.auction = {
      tileId: tile.id,
      tileName: tile.name,
      highestBid: 10,
      highestBidderId: null,
      highestBidderName: "لا يوجد",
      timeLeft: 10,
    };

    this.broadcastState(`بدأ المزاد على ${tile.name} بسعر افتتاحي 10!`);
    this.resetAuctionCountdown();
  }

  placeBid(socketId, amount) {
    if (this.phase !== "AUCTION" || !this.auction) return;
    const bidder = this.players.find((p) => p.id === socketId && !p.isBankrupt);
    if (!bidder) return;

    const minRequired = this.auction.highestBidderId ? this.auction.highestBid + 10 : 10;
    if (amount < minRequired || bidder.cash < amount) return;

    this.auction.highestBid = amount;
    this.auction.highestBidderId = bidder.id;
    this.auction.highestBidderName = bidder.name;
    this.auction.timeLeft = 6;

    this.broadcastState(`${bidder.name} زايد بمبلغ ${amount} على ${this.auction.tileName}`);
  }

  resetAuctionCountdown() {
    clearInterval(this.auctionTimer);
    this.auctionTimer = setInterval(() => {
      if (!this.auction) return clearInterval(this.auctionTimer);

      this.auction.timeLeft -= 1;
      this.io.to(this.roomId).emit("auction_tick", { timeLeft: this.auction.timeLeft });

      if (this.auction.timeLeft <= 0) {
        clearInterval(this.auctionTimer);
        this.finalizeAuction();
      }
    }, 1000);
  }

  finalizeAuction() {
    const { tileId, tileName, highestBid, highestBidderId, highestBidderName } = this.auction;
    if (highestBidderId) {
      const winner = this.players.find((p) => p.id === highestBidderId);
      winner.cash -= highestBid;
      winner.properties.push(tileId);
      this.ownership[tileId] = { ownerId: winner.id, houses: 0, mortgaged: false };
      this.broadcastState(`رسا المزاد على ${highestBidderName} وشراء ${tileName} مقابل ${highestBid}!`);
    } else {
      this.broadcastState(`انتهى المزاد على ${tileName} دون أي عروض.`);
    }

    this.auction = null;
    this.finishActionPhase(this.doublesCount > 0);
  }

  finishActionPhase(canRollAgain) {
    if (this.phase === "GAME_OVER") return;
    const current = this.getCurrentPlayer();
    if (canRollAgain && !current?.inJail && !current?.isBankrupt) {
      this.phase = "WAITING_FOR_ROLL";
      this.broadcastState(`${current.name} حصل على رمية إضافية!`);
    } else {
      this.phase = "END_TURN";
      this.broadcastState(`${current ? current.name : "اللاعب"} أنهى حركته؛ اضغط «إنهاء الدور» للانتقال للتالي.`);
    }
  }

  endTurn(socketId) {
    const player = this.getCurrentPlayer();
    if (!player || player.id !== socketId || this.phase !== "END_TURN") return;

    this.doublesCount = 0;
    let safetyCounter = 0;
    do {
      this.currentTurnIndex = (this.currentTurnIndex + 1) % this.players.length;
      safetyCounter += 1;
    } while (this.players[this.currentTurnIndex].isBankrupt && safetyCounter <= this.players.length);

    this.phase = "WAITING_FOR_ROLL";
    const nextPlayer = this.getCurrentPlayer();
    const jailHint = nextPlayer.inJail
      ? " (هو في السجن: يمكنه دفع كفالة 50 أو رمي النرد لمحاولة الخروج بمزدوج)"
      : "";
    this.broadcastState(`انتقل الدور إلى ${nextPlayer.name}${jailHint}`);
  }

  sendToJail(player) {
    player.position = 10;
    player.inJail = true;
    player.jailTurns = 0;
    this.doublesCount = 0;
    this.phase = "END_TURN";
  }

  transferMoney(fromPlayer, toPlayer, amount) {
    if (fromPlayer.cash < amount) {
      this.handleBankruptcy(fromPlayer, toPlayer);
      return;
    }
    fromPlayer.cash -= amount;
    if (toPlayer && !toPlayer.isBankrupt) {
      toPlayer.cash += amount;
    }
  }

  broadcastState(message, extra = {}) {
    this.io.to(this.roomId).emit("game_state", {
      message,
      phase: this.phase,
      winnerId: this.winnerId,
      currentPlayerId: this.getCurrentPlayer()?.id,
      players: this.players,
      ownership: this.ownership,
      auction: this.auction,
      pendingTrade: this.pendingTrade,
      lastCard: this.lastCard,
      ...extra,
    });
  }
}

module.exports = GameRoom;