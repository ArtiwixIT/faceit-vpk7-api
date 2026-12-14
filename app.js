const express = require("express");

const swaggerUi = require("swagger-ui-express");
const swaggerJsdoc = require("swagger-jsdoc");

const swaggerOptions = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Steam and FACEIT stats checker",
      version: "1.0.0",
      description: "Веб-API для сбора статистики Steam и CS2 (FACEIT), расчёта производных метрик и визуализации данных",
    },
    servers: [
      {
        url: "http://localhost:3000",
        description: "Локальный сервер",
      },
      {
        url: "https://steamfaceitstats-fogopq.msk1.amvera.tech/",
        description: "Облачный сервер Amvera",
      },
    ],
  },
  apis: ["./app.js"],
};

const path = require("path");
const app = express();
const fs = require("fs");

if (fs.existsSync("./.env")) {
  const { loadEnvFile } = require("node:process");
  loadEnvFile("./.env");
}

const port = process.env.PORT || 3000;

const { buildChartsData } = require("./faceitCharts");
// const { buffer } = require("node:stream/consumers");

app.set("view engine", "ejs");
app.set("views", "./views");
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));

app.use(express.static(path.join(__dirname, "styles")));

const swaggerDocs = swaggerJsdoc(swaggerOptions);
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocs));

/**
 * @swagger
 * /:
 *   get:
 *     summary: Главная страница веб-сервиса
 *     description: Возвращает HTML-форму для ввода ссылки на профиль Steam и выбора сервиса (Steam или FACEIT).
 *     responses:
 *       200:
 *         description: HTML-форма успешно загружена
 */
app.get("/", (req, res) => {
  res.render("index");
});

/**
 * @swagger
 * /submit:
 *   post:
 *     summary: Обработка ссылки Steam и маршрутизация
 *     description: Извлекает SteamID64 из ссылки (преобразуя Vanity URL через Steam API при необходимости) и перенаправляет на нужный раздел.
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema:
 *             type: object
 *             required:
 *               - steamlink
 *               - datatype
 *             properties:
 *               steamlink:
 *                 type: string
 *                 example: https://steamcommunity.com
 *               datatype:
 *                 type: string
 *                 enum: [steam, faceit]
 *     responses:
 *       302:
 *         description: Перенаправление на /steam/{steamid} или /faceit/{steamid}
 */
app.post("/submit", async (req, res) => {
  const steamLink = req.body.steamlink?.trim();
  const dataType = req.body.datatype;

  if (!steamLink) {
    return res.status(400).json({ error: "Steam link or ID is required." });
  }

  const result = steamLink.replace(/\/+$/, "").split("/").pop();

  let steamid = "";

  if (/^\d+$/.test(result)) {
    // Reject numbers that aren't valid SteamID64s
    if (!/^7656119\d{10}$/.test(result)) {
      return res.status(400).json({ error: "Invalid SteamID64." });
    }

    steamid = result;
  } else {
    // Custom profile name, e.g. iam_pancakes
    const baseUrl =
      "https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1";

    const response = await fetch(
      `${baseUrl}/?key=${process.env.STEAM_API_KEY}&vanityurl=${encodeURIComponent(result)}`,
    );

    const data = await response.json();

    if (data.response?.success !== 1) {
      return res.status(404).json({ error: "Steam user not found." });
    }

    steamid = data.response.steamid;
  }

  switch (dataType) {
    case "steam":
      return res.redirect(`/steam/${steamid}`);
    case "faceit":
      return res.redirect(`/faceit/${steamid}`);
  }
});

/**
 * @swagger
 * /steam/{steamid}:
 *   get:
 *     summary: Получение статистики профиля Steam
 *     description: Запрашивает сводную информацию профиля, друзей, библиотеку игр, недавнюю активность и достижения из Steam Web API.
 *     parameters:
 *       - in: path
 *         name: steamid
 *         required: true
 *         schema:
 *           type: string
 *         example: 76561198847579679
 *     responses:
 *       200:
 *         description: Страница со статистикой пользователя Steam
 */
app.get("/steam/:steamid", async (req, res) => {
  const steamid = req.params.steamid;
  const baseUrl =
    "https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002";

  const getBase = await fetch(
    `${baseUrl}/?key=${process.env.STEAM_API_KEY}&steamids=${steamid}`,
  );
  const baseData = await getBase.json();
  const player = baseData.response.players[0];

  const variableData = {};
  let realname = player.realname;
  const timeCreated = new Date(player.timecreated * 1000);
  const dateCreated = timeCreated.toISOString().split("T")[0];
  if (player.realname) {
    variableData.realname = realname;
  }

  // friends amount
  const friendsUrl =
    "https://api.steampowered.com/ISteamUser/GetFriendList/v0001";
  const getFriends = await fetch(
    `${friendsUrl}/?key=${process.env.STEAM_API_KEY}&steamid=${steamid}&relationship=friend`,
  );
  const friendsData = await getFriends.json();
  let friendAmount;
  if (Object.keys(friendsData).length != 0)
    variableData.friendAmount = friendsData.friendslist.friends.length;

  // games amount
  const gamesUrl =
    "https://api.steampowered.com/IPlayerService/GetOwnedGames/v0001";
  const getGames = await fetch(
    `${gamesUrl}/?key=${process.env.STEAM_API_KEY}&steamid=${steamid}&format=json`,
  );
  const gamesData = await getGames.json();
  const gameAmount = gamesData.response.game_count;

  // recent games
  const recentUrl =
    "https://api.steampowered.com/IPlayerService/GetRecentlyPlayedGames/v0001";
  const getRecent = await fetch(
    `${recentUrl}/?key=${process.env.STEAM_API_KEY}&steamid=${steamid}&format=json`,
  );
  const recentData = await getRecent.json();

  let recentTotal;
  let recentGames;
  let recentPlaytimeTotal = 0;
  let chartData;
  let achiID = [];
  let achievements;
  if (Object.keys(recentData.response).length === 0) {
    recentTotal = 0;
    recentGames = [{ name: "No activity", img_icon_url: "abc" }];
    chartData = { name: "No activity", hours: 0 };
  } else {
    recentTotal = recentData.response.total_count;
    recentGames = recentData.response.games;
    //console.log(recentGames);
    recentGames.forEach((game) => {
      recentPlaytimeTotal += game.playtime_2weeks;
      achiID.push(game.appid);
      //game.appid
    });
    //console.log(achiID);
    chartData = recentGames.map((game) => ({
      name: game.name,
      hours: Number((game.playtime_2weeks / 60).toFixed(1)),
    }));
    //console.log(recentPieChart);
    recentPlaytimeTotal = (recentPlaytimeTotal / 60).toFixed(1);

    achievements = await Promise.all(
      achiID.map(async (achi) => {
        const achiUrl =
          "https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v0001/";

        const response = await fetch(
          `${achiUrl}?appid=${achi}&key=${process.env.STEAM_API_KEY}&steamid=${steamid}`,
        );

        const data = await response.json();
        const stats = data.playerstats;

        console.log("App:", achi, "| Success:", stats.success);

        if (stats.success !== true) {
          return {
            game: stats.gameName ?? `App ${achi}`,
            unlocked: 0,
            total: 0,
          };
        }

        const achiArray = stats.achievements ?? [];

        return {
          game: stats.gameName,
          unlocked: achiArray.filter((a) => a.achieved === 1).length,
          total: achiArray.length,
        };
      }),
    );

    console.log(achievements);
  }

  res.render("steam", {
    variableData: variableData,
    nickname: player.personaname,
    avatarUrl: player.avatarfull,
    dateCreated: dateCreated,
    gameAmount: gameAmount,
    recentTotal: recentTotal,
    recentGames: recentGames,
    recentPlaytimeTotal: recentPlaytimeTotal,
    chartData: chartData,
    achievements: achievements,
  });
});

/**
 * @swagger
 * /faceit/{steamid}:
 *   get:
 *     summary: Получение статистики CS2 (FACEIT) и расчёт метрик
 *     description: Выгружает данные игрока из FACEIT Data API v4, рассчитывает игры с K/D ≥ 1 KPR, DPR, KAPR, лучшую карту за 10 матчей и данные для графиков Chart.js.
 *     parameters:
 *       - in: path
 *         name: steamid
 *         required: true
 *         schema:
 *           type: string
 *         example: 76561198847579679
 *     responses:
 *       200:
 *         description: Страница с аналитикой FACEIT и графиками Chart.js
 */
app.get("/faceit/:steamid", async (req, res) => {
  const faceitApiKey = Buffer.from(
    process.env.FACEIT_API_KEY_BASE64,
    "base64",
  ).toString("utf8");
  const baseUrl = "https://open.faceit.com/data/v4";
  const steamid = req.params.steamid;
  const game = "cs2";

  const playerResponce = await fetch(
    `${baseUrl}/players?game=${game}&game_player_id=${steamid}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${faceitApiKey}`,
        Accept: "application/json",
      },
    },
  );
  const player = await playerResponce.json();

  const statsResponce = await fetch(
    `${baseUrl}/players/${player.player_id}/stats/${game}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${faceitApiKey}`,
        Accept: "application/json",
      },
    },
  );
  const stats = await statsResponce.json();

  if (!player.player_id || !stats.lifetime) {
    return res.send(`
      <div style="font-family: sans-serif; padding: 40px; text-align: center;">
        <h2>Профиль FACEIT или статистика по CS2 не найдены</h2>
        <p>У этого аккаунта Steam нет привязанного профиля FACEIT либо ещё не сыграно ни одного матча в CS2.</p>
        <a href="/">Вернуться назад</a>
      </div>
    `);
  }

  const matchesResponce = await fetch(
    `${baseUrl}/players/${player.player_id}/games/${game}/stats?limit=10`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${faceitApiKey}`,
        Accept: "application/json",
      },
    },
  );
  const matchesData = await matchesResponce.json();

  let last10Wins = 0;
  let last10Losses = 0;

  const recentMatches = matchesData.items.map((item) => {
    const s = item.stats;
    const isWin = s["Result"] === "1";

    if (isWin) {
      last10Wins++;
    } else {
      last10Losses++;
    }

    return {
      isWin,
      map: s["Map"].replace("de_", ""),
      score: s["Score"].replace("/", ":"),
      kills: s["Kills"],
      assists: s["Assists"],
      deaths: s["Deaths"],
      headshots: s["Headshots %"],
      date: new Date(s["Match Finished At"]).toLocaleDateString("ru-RU"),
    };
  });

  let goodKdGames = 0;
  let totalKills = 0;
  let totalDeaths = 0;
  let totalAssists = 0;
  let totalRounds = 0;
  const mapWins = {};

  for (const item of matchesData.items) {
    const s = item.stats;

    const kd = Number(s["K/D Ratio"]);
    const kills = Number(s["Kills"]);
    const deaths = Number(s["Deaths"]);
    const assists = Number(s["Assists"]);
    const rounds = Number(s["Rounds"]);
    const mapName = s["Map"].replace("de_", "");
    const isWin = s["Result"] === "1";

    if (kd >= 1) {
      goodKdGames++;
    }

    totalKills += kills;
    totalDeaths += deaths;
    totalAssists += assists;
    totalRounds += rounds;

    if (isWin) {
      if (!mapWins[mapName]) {
        mapWins[mapName] = 0;
      }
      mapWins[mapName]++;
    }
  }

  let bestMap = "Нет побед";
  let maxWins = 0;

  for (const map in mapWins) {
    if (mapWins[map] > maxWins) {
      maxWins = mapWins[map];
      bestMap = `${map} (${maxWins} побед)`;
    }
  }

  const matchesCount = matchesData.items.length;
  const kdAboveOnePercent = Math.round((goodKdGames / matchesCount) * 100);
  const kpr = (totalKills / totalRounds).toFixed(2);
  const dpr = (totalDeaths / totalRounds).toFixed(2);
  const kapr = ((totalKills + totalAssists) / totalRounds).toFixed(2);

  const chartsData = buildChartsData(matchesData.items);

  res.render("faceit", {
    nickname: player.nickname,
    avatarUrl: player.avatar,
    country: player.country,
    skillLevel: player.games?.cs2?.skill_level,
    elo: player.games?.cs2?.faceit_elo,
    region: player.games?.cs2?.region,
    verified: player.verified,
    activatedAt: new Date(player.activated_at).toLocaleDateString("ru-RU"),

    matches: stats.lifetime["Matches"],
    wins: stats.lifetime["Wins"],
    winRate: stats.lifetime["Win Rate %"],
    kdRatio: stats.lifetime["Average K/D Ratio"],
    winStreak: stats.lifetime["Current Win Streak"],
    headshots: stats.lifetime["Average Headshots %"],

    last10Wins,
    last10Losses,
    recentMatches,

    kdAboveOnePercent,
    kpr,
    dpr,
    kapr,
    bestMap,
    chartsData,
  });
});

app.listen(port, () => {
  console.log(`App is running on port http://localhost:${port}`);
});
