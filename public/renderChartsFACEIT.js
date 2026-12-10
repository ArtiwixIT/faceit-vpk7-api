const grid = document.getElementById("chartsGrid");
const charts = JSON.parse(grid.dataset.charts);

new Chart(document.getElementById("winLossChart"), {
  type: "doughnut",
  data: {
    labels: ["Win", "Loss"],
    datasets: [{
      data: [charts.wins, charts.losses],
      backgroundColor: ["#22c55e", "#ef4444"],
      borderWidth: 0
    }]
  }
});

new Chart(document.getElementById("kdMapChart"), {
  type: "bar",
  data: {
    labels: charts.maps,
    datasets: [{
      label: "Средний K/D",
      data: charts.avgKdByMap,
      backgroundColor: "#3b82f6",
      borderRadius: 6
    }]
  },
  options: {
    plugins: { legend: { display: false } },
    scales: { y: { beginAtZero: true } }
  }
});

new Chart(document.getElementById("kdTrendChart"), {
  type: "line",
  data: {
    labels: charts.matchLabels,
    datasets: [{
      label: "K/D",
      data: charts.matchKdList,
      borderColor: "#ff5500",
      backgroundColor: "rgba(255, 85, 0, 0.15)",
      tension: 0.3,
      fill: true,
      pointRadius: 4
    }]
  },
  options: {
    plugins: { legend: { display: false } },
    scales: { y: { beginAtZero: true } }
  }
});

new Chart(document.getElementById("killsDeathsChart"), {
  type: "bar",
  data: {
    labels: charts.maps,
    datasets: [
      {
        label: "Avg Kills",
        data: charts.avgKillsByMap,
        backgroundColor: "#3b82f6",
        borderRadius: 4
      },
      {
        label: "Avg Deaths",
        data: charts.avgDeathsByMap,
        backgroundColor: "#ef4444",
        borderRadius: 4
      }
    ]
  },
  options: {
    scales: { y: { beginAtZero: true } }
  }
});
