const express = require("express");
const app = express();
const port = 3000;

const { loadEnvFile } = require("node:process");
loadEnvFile("./.env");

app.set("view engine", "ejs");
app.set("views", "./views");
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.render("index");
});

app.post("/submit", async (req, res) => {
  const steamLink = req.body.steamlink;
  const dataType = req.body.datatype;

  const cleanUrl = steamLink.replace(/\/+$/, "");
  const result = cleanUrl.slice(cleanUrl.lastIndexOf("/") + 1);

  let steamid = "";
  const isSteamId64 = /^7656119\d{10}$/.test(result);

  if (isSteamId64) {
    steamid = result;
  } else {
    const baseUrl =
      "https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1";
    const response = await fetch(
      `${baseUrl}/?key=${process.env.STEAM_API_KEY}&vanityurl=${result}`,
    );
    const data = await response.json();
    steamid = data.response.steamid;
  }

  switch (dataType) {
    case "steam":
      return res.redirect(`/steam/${steamid}`);
    case "faceit":
      return res.redirect(`/faceit/${steamid}`);
  }
});

app.get("/steam/:steamid", async (req, res) => {
  const steamid = req.params.steamid;
  const baseUrl =
    "https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002";
  const response = await fetch(
    `${baseUrl}/?key=${process.env.STEAM_API_KEY}&steamids=${steamid}`,
  );
  const data = await response.json();

  const player = data.response.players[0];
  console.log(player);
  res.render("steam", {
    nickname: player.personaname,
    realname: player.realname,
    avatarUrl: player.avatarfull,
  });
});

app.get("/faceit/:steamid", async (req, res) => {
  const baseUrl = "https://open.faceit.com/data/v4";
  const steamid = req.params.steamid;
  console.log(steamid);
  const game = "cs2";
  const response = await fetch(
    `${baseUrl}/players?game=${game}&game_player_id=${steamid}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${process.env.FACEIT_API_KEY}`,
        Accept: "application/json",
      },
    },
  );
  const data = await response.json();
  // res.json(data);
  res.render("faceit", {
    nickname: data.nickname,
    avatarUrl: data.avatar,
    country: data.country,
    skillLevel: data.games?.cs2?.skill_level,
    elo: data.games?.cs2?.faceit_elo,
    region: data.games?.cs2?.region,
  });
});

app.listen(port, () => {
  console.log(`App is running on port http://localhost:${port}`);
});

// 76561198261011518

//https://api.steampowered.com/IPlayerService/GetOwnedGames/v0001/?key=6E63339CF751E09F8510794037C4F23E&steamid=76561198261011518&include_appinfo=true&format=json
//https://media.steampowered.com/steamcommunity/public/images/apps/70/95be6d131fc61f145797317ca437c9765f24b41c.jpg
