# Goodminton Pet Room V2

Production deploy: apply `supabase_pet_bond_migration.sql` to the existing Goodminton project before publishing Pages. It creates separate, owner-scoped progress and daily claim tables and does not change any profile, coin, inventory, or game-result rows. The migration is repeatable and transactional.

Daily claims follow Asia/Taipei time. Walk, pat, pick-up and one stored same-day game award 4, 6, 8 and 12 points respectively, each at most once a day per account. The awarded pet must be the visible companion. A pet can accumulate up to 180. Evolution remains disabled, even at 180. The production bundle uses the real Supabase client and the approved original-form frame art. Synthetic preview data and evolved test controls are not deployed.
