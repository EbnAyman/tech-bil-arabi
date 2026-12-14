CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  date TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  body TEXT NOT NULL,
  source TEXT NOT NULL,
  sourceAuthor TEXT NOT NULL DEFAULT '',
  sourceUrl TEXT NOT NULL,
  image TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS articles_date_idx ON articles(date DESC);
