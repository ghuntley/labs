"""The score's recurring tunes. All original. Each is (chords, melody), eight bars of 4/4 unless noted."""

# The main theme, in D: an open rising fifth that tumbles back down with a grin.
MAIN = ('D | Bm | G | A | D | F#m | G A | D',
        "D5:.5 A5:1.5 G5:.5 F#5:.5 E5:.5 F#5:.5 | D5:1 B4:1 D5:.5 E5:.5 F#5:1 | G5:1.5 F#5:.5 E5:1 B4:1 | C#5:1 E5:1 A5:2 | "
        "D5:.5 A5:1.5 B5:.5 A5:.5 F#5:.5 D5:.5 | C#5:1 F#5:1 A5:1.5 G#5:.5 | G5:1 E5:1 C#5:.5 E5:.5 G5:1 | F#5:3 r:1")
MAIN_B = ('G | A | F#m | Bm | Em | G | A7sus4 A7 | A7',
          "B4:1.5 D5:.5 G5:2 | A5:1.5 G5:.5 E5:2 | C#5:1 F#5:1 A5:1.5 F#5:.5 | D5:3 r:1 | E5:1 G5:1 B5:1.5 A5:.5 | G5:1.5 F#5:.5 D5:2 | E5:2 C#5:1 E5:1 | G5:2 E5:1 r:1")
# The same tune in D minor.
MAIN_MIN = ('Dm | Bb | Gm | A | Dm | F | Gm A | Dm',
            "D5:.5 A5:1.5 G5:.5 F5:.5 E5:.5 F5:.5 | D5:1 Bb4:1 D5:.5 E5:.5 F5:1 | G5:1.5 F5:.5 D5:1 Bb4:1 | C#5:1 E5:1 A5:2 | "
            "D5:.5 A5:1.5 Bb5:.5 A5:.5 F5:.5 D5:.5 | C5:1 F5:1 A5:1.5 G5:.5 | G5:1 E5:.5 D5:.5 C#5:.5 E5:.5 G5:1 | F5:1 E5:1 D5:2")

# Shrek and Fiona, in F.
LOVE = ('F | Am/E | Dm | Bb | F/C | Dm7 | Gm7 | C7sus4 C7',
        "C5:1.5 F5:.5 A5:2 | G5:1.5 E5:.5 C5:2 | D5:1 F5:1 A5:1.5 G5:.5 | F5:3 r:1 | C5:1.5 F5:.5 A5:1 C6:1 | C6:1 A5:1 F5:2 | G5:1.5 A5:.5 Bb5:1 D5:1 | F5:2 E5:2")
LOVE_B = ('Bb | C | Am | Dm | Gm | Bb/C | F | F',
          "D5:1.5 F5:.5 Bb5:2 | A5:1 G5:1 E5:2 | C5:1.5 E5:.5 A5:2 | G5:1 F5:1 D5:2 | Bb4:1 D5:1 G5:1.5 F5:.5 | F5:2 E5:1 G5:1 | F5:4 | r:4")
LOVE_MIN = ('Fm | Ab/Eb | Db | Bbm | Fm/C | Dbmaj7 | Gm7b5 | C7',
            "C5:1.5 F5:.5 Ab5:2 | G5:1.5 Eb5:.5 C5:2 | Db5:1 F5:1 Ab5:1.5 G5:.5 | F5:3 r:1 | C5:1.5 F5:.5 Ab5:1 C6:1 | C6:1 Ab5:1 F5:2 | G5:1.5 F5:.5 Db5:1 Bb4:1 | C5:4")

# The Fairy Godmother: a sugared waltz in C minor that keeps slipping sideways. 3/4, sixteen bars.
FAIRY = ('Cm | Cm | Ab | Ab | Fm | Fm | G7 | G7 | Cm | Cm | Db | Db | Fm | D7 | G7 | G7',
         "G5:2 Eb5:1 | C5:1 Eb5:1 F#5:1 | Ab5:2 Eb5:1 | C5:3 | F5:1 Ab5:1 C6:1 | B5:1 C6:1 Ab5:1 | G5:2 F5:1 | D5:3 | "
         "G5:2 Eb5:1 | C5:1 Eb5:1 G5:1 | Ab5:2 F5:1 | Db5:3 | C5:1 F5:1 Ab5:1 | F#5:1 A5:1 C6:1 | B5:2 G5:1 | G5:2 r:1")
FAIRY_SWEET = ('C | C | Am | Am | F | F | G7 | G7 | C | E7 | Am | D7 | F | G7 | C | G7',
               "G5:2 E5:1 | C5:1 E5:1 G5:1 | A5:2 E5:1 | C5:3 | F5:1 A5:1 C6:1 | B5:1 C6:1 A5:1 | G5:2 F5:1 | D5:3 | "
               "G5:2 E5:1 | G#5:1 B5:1 D6:1 | C6:2 A5:1 | F#5:3 | A5:1 C6:1 A5:1 | G5:1 F5:1 D5:1 | C5:3 | r:3")

# Prince Charming's self-regard, in Bb.
PRINCE = ('Bb | Eb | Bb/F | F7 | Gm | Eb | Cm7 F7 | Bb',
          "F4:.75 Bb4:.25 D5:1.5 C5:.5 Bb4:1 | Eb5:1.5 D5:.5 C5:1 Bb4:1 | D5:.75 F5:.25 Bb5:2 A5:.5 G5:.5 | F5:3 r:1 | "
          "G5:.75 G5:.25 Bb5:1.5 A5:.5 G5:1 | Eb5:1 G5:1 Bb5:1.5 G5:.5 | G5:1 Eb5:1 F5:1 A5:1 | Bb5:3 r:1")

# Puss, in E Phrygian.
PUSS = ('Am | G | F | E | Am | G | F | E',
        "E5:.5 A5:1 B5:.5 C6:1 B5:.5 A5:.5 | B5:1.5 G5:.5 D5:2 | C5:.5 F5:1 G5:.5 A5:1 G5:.5 F5:.5 | E5:3 r:1 | "
        "A5:.75 B5:.25 C6:1 E6:1 D6:.5 C6:.5 | D6:1.5 B5:.5 G5:2 | A5:.5 G5:.5 F5:.5 E5:.5 F5:1 A5:.5 G#5:.5 | E5:3 r:1")

# Donkey's chatter, in G.
CHATTER = ('G | Em | C | D7 | G | E7 | Am D7 | G',
           "G4:.5' B4:.5' D5:.5' B4:.5' E5:.5 D5:.5 r:1 | E5:.5' D5:.5' B4:.5' G4:.5' B4:1 r:1 | C5:.5' E5:.5' G5:.5' E5:.5' A5:.5 G5:.5 E5:1 | F#5:.5' E5:.5' D5:.5' C5:.5' A4:1 r:1 | "
           "G4:.5' B4:.5' D5:.5' G5:.5' F#5:.5 G5:.5 r:1 | G#5:.5' E5:.5' D5:.5' B4:.5' G#4:1 B4:1 | C5:.5 E5:.5 A5:1 F#5:.5 D5:.5 C5:1 | B4:.5' D5:.5' G5:1 r:2")
