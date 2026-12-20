-- Match formats as a recipe (see src/lib/formats.ts). The six original codes stay valid; new codes
-- describe the rules: sets (s1g4t3x5s = one set, first to 4, tiebreak to 5 at 3-3, sudden death),
-- a tiebreak-only match (tb10), Americano points (p24e4 = 24 points, serve every 4) and timed (m60).
-- The pattern must match FORMAT_CODE_RE in the app.
alter table public.matches drop constraint if exists matches_format_check;
alter table public.matches add constraint matches_format_check check (
  format ~ '^(bo3|bo3_stb|race[4689]|s[13]g[1-9][0-9]?w?(t[0-9]{1,2}x[0-9]{1,2}s?)?(-stb[0-9]{1,2}s?)?|tb[0-9]{1,2}s?|p[0-9]{1,3}e[0-9]{1,2}|m[0-9]{1,3})$'
);

-- A draw is possible now (Americano 12-12, or equal games when a timed match ends): winner_team
-- stays null. Nothing to change in the column; this note is for readers of the schema.
comment on column public.matches.winner_team is 'A or B; null while playing, and for a draw (Americano or timed).';
