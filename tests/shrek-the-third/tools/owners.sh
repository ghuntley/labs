# Paths each area owns, relative to the repo root.
G=games/shrek-the-third; T=tests/shrek-the-third
paths() { case "$1" in
  crown|quest) echo "$G/story/$1 $G/assets/$1 $T/$1" ;;
  visuals) paths gfx; paths fx; paths world; paths vendor ;;
  vendor) echo "$G/vendor $T/vendor" ;;
  cast) paths beasts; paths people ;;
  *) echo "$G/$1 $G/assets/$1 $T/$1" ;;
esac; }
