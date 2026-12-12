CREATE TABLE IF NOT EXISTS private_hands (
  plot_id TEXT NOT NULL,
  slot TEXT NOT NULL,
  hand_json TEXT NOT NULL,
  updated_ms INTEGER NOT NULL,
  PRIMARY KEY (plot_id, slot)
);
