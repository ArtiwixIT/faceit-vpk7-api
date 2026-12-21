const express = require("express");
const path = require("path");
const fs = require("fs");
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

if (fs.existsSync("./.env")) {
  const { loadEnvFile } = require("node:process");
  loadEnvFile("./.env");
}

const app = express();
const port = process.env.PORT || 3000;
const { buildChartsData } = require("./faceitCharts");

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
 *                 example: https://steamcommunity.com/id/ARTIWIX
 *     responses:
 *       302:
 *         description: Перенаправление на /faceit/{steamid}
 */
app.post("/submit", async (req, res) => {
  const steamLink = req.body.steamlink?.trim();

  if (!steamLink) {
    return res.status(400).json({ error: "Steam link or ID is required." });
  }

  const result = steamLink.replace(/\/+$/, "").split("/").pop();

  let steamid = "";

  if (/^\d+$/.test(result)) {
    if (!/^7656119\d{10}$/.test(result)) {
      return res.status(400).json({ error: "Invalid SteamID64." });
    }

    steamid = result;
  } else {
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

  return res.redirect(`/faceit/${steamid}`);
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
  const faceitApiKey = process.env.FACEIT_API_KEY;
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
