# Neta Brawls Notes

## Task 1 checkpoint
- Shipped: scaffold, mulberry32 rng, fixed-step clock, purity test.
- Versions (exact, all compatible, no conflicts): three 0.187.0, typescript 7.0.2, vite 8.3.6, vitest 5.1.0, @biomejs/biome 2.6.5, @types/three 0.187.0, @types/node (tests only).
- Clock keeps integer carry in millisecond-ticks (ms * 60, compared to 1000), so no float state.
- Brief deviation: the "8 ms twice gives 0 then 1" case is arithmetically impossible at exact 60 Hz (16 ms < 16.67 ms), so the test uses 9 ms twice.
- Purity test follows ruling R1 (code-use patterns, not bare prose).
