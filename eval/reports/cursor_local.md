# Cursor benchmark

Local synthetic inputs exercise the algorithms. These timings cover matching only.

| Track                                         | Matches | Median matcher latency |
| --------------------------------------------- | ------: | ---------------------: |
| ±30/90/180-second caption drift               |   30/30 |               0.633 ms |
| Dropped-word Hough votes within 2 seconds     |   30/30 |               0.017 ms |
| BM25 matching with the same dropped words     |   30/30 |                      — |
| Chapter IDF with a simulated OCR substitution |   20/20 |               0.042 ms |
