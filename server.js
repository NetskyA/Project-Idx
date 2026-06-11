import express from "express";
import YahooFinance from "yahoo-finance2";

const yahooFinance = new YahooFinance();

const app = express();

const PORT = process.env.PORT || 5173;

app.use(express.static("public"));

function normalizeSymbol(input) {
  const s = String(input || "").trim().toUpperCase();

  if (!s) return "";

  return s.includes(".") ? s : `${s}.JK`;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function withRetry(fn, retries = 3, delayMs = 1500) {
  let lastError;

  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;

      const msg = String(err?.message || "");

      const retryable =
        msg.includes("429") ||
        msg.includes("Too Many Requests") ||
        msg.includes("timeout") ||
        msg.includes("fetch failed");

      if (retryable && i < retries - 1) {
        console.log(`Retry ${i + 1}/${retries}`);
        await sleep(delayMs * (i + 1));
        continue;
      }

      throw err;
    }
  }

  throw lastError;
}

app.get("/api/stock/quote", async (req, res) => {
  try {
    const symbol = normalizeSymbol(req.query.symbol);

    if (!symbol) {
      return res.status(400).json({
        error: "symbol is required"
      });
    }

    console.log("QUOTE REQUEST:", symbol);

    const q = await withRetry(() =>
      yahooFinance.quote(symbol)
    );

    res.json({
      symbol: q.symbol,
      shortName: q.shortName,
      longName: q.longName,
      regularMarketPrice: q.regularMarketPrice,
      previousClose: q.regularMarketPreviousClose,
      regularMarketOpen: q.regularMarketOpen,
      dayHigh: q.regularMarketDayHigh,
      dayLow: q.regularMarketDayLow,
      regularMarketVolume: q.regularMarketVolume,
      fiftyTwoWeekHigh: q.fiftyTwoWeekHigh,
      fiftyTwoWeekLow: q.fiftyTwoWeekLow,
      epsTrailingTwelveMonths: q.epsTrailingTwelveMonths,
      bookValue: q.bookValue,
      returnOnEquity: q.returnOnEquity
    });

  } catch (err) {
    console.error("========== QUOTE ERROR ==========");
    console.error(err);

    res.status(500).json({
      error: err.message
    });
  }
});

app.get("/api/stock/search", async (req, res) => {
  try {
    const query = String(req.query.query || "").trim();

    if (!query) {
      return res.status(400).json({
        error: "query is required"
      });
    }

    console.log("SEARCH:", query);

    const result = await withRetry(() =>
      yahooFinance.search(query)
    );

    const quotes = Array.isArray(result?.quotes)
      ? result.quotes
      : [];

    const mapped = quotes
      .slice(0, 10)
      .map(item => ({
        symbol: item.symbol,
        name:
          item.shortname ||
          item.longname ||
          item.symbol,
        shortname: item.shortname || null,
        longname: item.longname || null,
        exchDisp: item.exchDisp || null,
        typeDisp: item.typeDisp || null
      }));

    res.json(mapped);

  } catch (err) {
    console.error("========== SEARCH ERROR ==========");
    console.error(err);

    res.status(500).json({
      error: err.message
    });
  }
});

app.get("/api/stock/history", async (req, res) => {
  try {
    const symbol = normalizeSymbol(req.query.symbol);

    if (!symbol) {
      return res.status(400).json({
        error: "symbol is required"
      });
    }

    console.log("HISTORY:", symbol);

    const result = await withRetry(() =>
      yahooFinance.chart(symbol, {
        period1: new Date(
          Date.now() - 90 * 24 * 60 * 60 * 1000
        ),
        interval: "1d"
      })
    );

    const rows = (result?.quotes || []).map(q => ({
      date: q.date,
      open: q.open,
      high: q.high,
      low: q.low,
      close: q.close,
      volume: q.volume
    }));

    res.json(rows);

  } catch (err) {
    console.error("========== HISTORY ERROR ==========");
    console.error(err);

    res.status(500).json({
      error: err.message
    });
  }
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    time: new Date().toISOString()
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});