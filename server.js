const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const GameRoom = require("./game/GameRoom");

const app = express();
app.use(express.static(path.join(__dirname, "public")));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const rooms = new Map();

function generateRoomCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

io.on("connection", (socket) => {
  socket.on("create_room", ({ playerName, maxPlayers }, callback) => {
    const roomId = generateRoomCode();
    const room = new GameRoom(roomId, io, { maxPlayers });
    rooms.set(roomId, room);

    socket.join(roomId);
    socket.data.roomId = roomId;
    room.addPlayer(socket.id, playerName);

    callback({ roomId });
  });

  socket.on("join_room", ({ roomId, playerName }, callback) => {
    const room = rooms.get(roomId.toUpperCase());
    if (!room) return callback({ error: "رمز الغرفة غير صحيح" });

    const res = room.addPlayer(socket.id, playerName);
    if (res.error) return callback(res);

    socket.join(room.roomId);
    socket.data.roomId = room.roomId;
    callback({ success: true, roomId: room.roomId });
  });

  socket.on("start_game", () => rooms.get(socket.data.roomId)?.startGame());
  socket.on("roll_dice", () => rooms.get(socket.data.roomId)?.rollDice(socket.id));
  socket.on("pay_jail_fine", () => rooms.get(socket.data.roomId)?.payJailFine(socket.id));
  socket.on("buy_property", () => rooms.get(socket.data.roomId)?.buyProperty(socket.id));
  socket.on("skip_action", () => rooms.get(socket.data.roomId)?.skipAction(socket.id));
  socket.on("start_auction", () => rooms.get(socket.data.roomId)?.startAuction(socket.id));
  socket.on("place_bid", ({ amount }) => rooms.get(socket.data.roomId)?.placeBid(socket.id, amount));
  socket.on("end_turn", () => rooms.get(socket.data.roomId)?.endTurn(socket.id));

  socket.on("build_house", ({ tileId }, callback) => {
    const res = rooms.get(socket.data.roomId)?.buildHouse(socket.id, tileId);
    if (typeof callback === "function" && res) callback(res);
  });

  socket.on("sell_house", ({ tileId }, callback) => {
    const res = rooms.get(socket.data.roomId)?.sellHouse(socket.id, tileId);
    if (typeof callback === "function" && res) callback(res);
  });

  socket.on("mortgage_property", ({ tileId }, callback) => {
    const res = rooms.get(socket.data.roomId)?.mortgageProperty(socket.id, tileId);
    if (typeof callback === "function" && res) callback(res);
  });

  socket.on("unmortgage_property", ({ tileId }, callback) => {
    const res = rooms.get(socket.data.roomId)?.unmortgageProperty(socket.id, tileId);
    if (typeof callback === "function" && res) callback(res);
  });

  socket.on("propose_trade", (offer, callback) => {
    const res = rooms.get(socket.data.roomId)?.proposeTrade(socket.id, offer);
    if (typeof callback === "function" && res) callback(res);
  });

  socket.on("respond_trade", ({ accept }, callback) => {
    const res = rooms.get(socket.data.roomId)?.respondTrade(socket.id, accept);
    if (typeof callback === "function" && res) callback(res);
  });

  socket.on("disconnect", () => {
    const room = rooms.get(socket.data.roomId);
    if (room) {
      room.broadcastState("انقطع اتصال أحد اللاعبين مؤقتاً...");
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Bank Al-Hazz Multiplayer Server running on port ${PORT}`);
});