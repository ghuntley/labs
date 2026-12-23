-- Lean 4.19, no third-party imports. L is the triangle, · is binary application.
inductive Tree where
  | leaf
  | stem (t : Tree)
  | fork (l r : Tree)
deriving Repr, DecidableEq
open Tree

def mirror : Tree → Tree
  | leaf => leaf
  | stem t => stem (mirror t)
  | fork a b => fork (mirror b) (mirror a)

theorem mirror_twice (t : Tree) : mirror (mirror t) = t := by
  induction t with
  | leaf => rfl
  | stem _ ih => exact congrArg stem ih
  | fork a b left right =>
    change fork (mirror (mirror a)) (mirror (mirror b)) = fork a b
    rw [left, right]

inductive Term where
  | L
  | ap (f a : Term)
open Term
infixl:70 " •ₜ " => Term.ap

def encode : Tree → Term
  | leaf => L
  | stem a => L •ₜ encode a
  | fork a b => L •ₜ encode a •ₜ encode b

-- Reflexive transitive compatible closure of exactly the five triage rules.
inductive Red : Term → Term → Prop where
  | refl (a) : Red a a
  | trans {a b c} : Red a b → Red b c → Red a c
  | congr {f g a b} : Red f g → Red a b → Red (f •ₜ a) (g •ₜ b)
  | k (y z) : Red (L •ₜ L •ₜ y •ₜ z) y
  | s (x y z) : Red (L •ₜ (L •ₜ x) •ₜ y •ₜ z) (x •ₜ z •ₜ (y •ₜ z))
  | leaf (w x y) : Red (L •ₜ (L •ₜ w •ₜ x) •ₜ y •ₜ L) w
  | stem (w x y u) : Red (L •ₜ (L •ₜ w •ₜ x) •ₜ y •ₜ (L •ₜ u)) (x •ₜ u)
  | fork (w x y u v) : Red (L •ₜ (L •ₜ w •ₜ x) •ₜ y •ₜ (L •ₜ u •ₜ v)) (y •ₜ u •ₜ v)

def K := L •ₜ L
def I := L •ₜ (L •ₜ K) •ₜ K

theorem ri (a) : Red (I •ₜ a) a :=
  .trans (.s K K a) (.k a (K •ₜ a))

theorem rs {f g x u v} (p : Red (f •ₜ x) u) (q : Red (g •ₜ x) v) :
    Red (L •ₜ (L •ₜ f) •ₜ g •ₜ x) (u •ₜ v) :=
  .trans (.s f g x) (.congr p q)

-- BEGIN COMBINATORS
def stemC := ((L •ₜ (L •ₜ (K •ₜ (L •ₜ (L •ₜ (K •ₜ L)))))) •ₜ ((L •ₜ (L •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ K))) •ₜ ((L •ₜ (L •ₜ I)) •ₜ I)))))) •ₜ (K •ₜ I)))

theorem stemC_spec (self a : Term) :
    Red (stemC •ₜ self •ₜ a) (L •ₜ ((self •ₜ self) •ₜ a)) :=
  (Red.trans (Red.congr (rs (Red.k (L •ₜ (L •ₜ (K •ₜ L))) self) (rs (rs (Red.k L self) (rs (Red.k L self) (rs (Red.k K self) (rs (ri self) (ri self))))) (Red.k I self))) (Red.refl a)) (rs (Red.k L a) (rs (Red.k (self •ₜ self) a) (ri a))))

def flipC := ((L •ₜ (L •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ K))) •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ (L •ₜ (L •ₜ (K •ₜ L)))))) •ₜ ((L •ₜ (L •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ K))) •ₜ ((L •ₜ (L •ₜ I)) •ₜ I)))))) •ₜ (K •ₜ I)))))))))) •ₜ ((L •ₜ (L •ₜ (K •ₜ (L •ₜ (L •ₜ (K •ₜ K)))))) •ₜ ((L •ₜ (L •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ K))) •ₜ ((L •ₜ (L •ₜ I)) •ₜ I)))))) •ₜ (K •ₜ I))))

theorem flipC_spec (self a b : Term) :
    Red (flipC •ₜ self •ₜ a •ₜ b) ((L •ₜ ((self •ₜ self) •ₜ b)) •ₜ ((self •ₜ self) •ₜ a)) :=
  (Red.trans (Red.congr (Red.congr (rs (rs (Red.k L self) (rs (Red.k L self) (rs (Red.k K self) (rs (Red.k L self) (rs (Red.k L self) (rs (Red.k (L •ₜ (L •ₜ (K •ₜ L))) self) (rs (rs (Red.k L self) (rs (Red.k L self) (rs (Red.k K self) (rs (ri self) (ri self))))) (Red.k I self)))))))) (rs (Red.k (L •ₜ (L •ₜ (K •ₜ K))) self) (rs (rs (Red.k L self) (rs (Red.k L self) (rs (Red.k K self) (rs (ri self) (ri self))))) (Red.k I self)))) (Red.refl a)) (Red.refl b)) (Red.trans (Red.congr (rs (Red.k (L •ₜ (L •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ (self •ₜ self)))) •ₜ I)))) a) (rs (Red.k K a) (rs (Red.k (self •ₜ self) a) (ri a)))) (Red.refl b)) (rs (rs (Red.k L b) (rs (Red.k (self •ₜ self) b) (ri b))) (Red.k ((self •ₜ self) •ₜ a) b))))

def walkC := ((L •ₜ (L •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ K))) •ₜ ((L •ₜ (L •ₜ ((L •ₜ (L •ₜ (K •ₜ L))) •ₜ ((L •ₜ (L •ₜ (K •ₜ (L •ₜ L)))) •ₜ ((L •ₜ (L •ₜ (K •ₜ stemC))) •ₜ I))))) •ₜ ((L •ₜ (L •ₜ (K •ₜ flipC))) •ₜ I))))))) •ₜ (K •ₜ I))

theorem walkC_spec (self t : Term) :
    Red (walkC •ₜ self •ₜ t) (((L •ₜ ((L •ₜ L) •ₜ (stemC •ₜ self))) •ₜ (flipC •ₜ self)) •ₜ t) :=
  (Red.trans (Red.congr (rs (rs (Red.k L self) (rs (Red.k L self) (rs (Red.k K self) (rs (rs (Red.k L self) (rs (Red.k (L •ₜ L) self) (rs (Red.k stemC self) (ri self)))) (rs (Red.k flipC self) (ri self)))))) (Red.k I self)) (Red.refl t)) (rs (Red.k ((L •ₜ ((L •ₜ L) •ₜ (stemC •ₜ self))) •ₜ (flipC •ₜ self)) t) (ri t)))
-- END COMBINATORS

def program := walkC •ₜ walkC

theorem executes (t : Tree) : Red (program •ₜ encode t) (encode (mirror t)) := by
  induction t with
  | leaf =>
      exact .trans (walkC_spec walkC L) (.leaf _ _ _)
  | stem a ih =>
      exact .trans (walkC_spec walkC (encode (.stem a)))
        (.trans (.stem _ _ _ _) (.trans (stemC_spec walkC (encode a)) (.congr (.refl L) ih)))
  | fork a b ha hb =>
      exact .trans (walkC_spec walkC (encode (.fork a b)))
        (.trans (.fork _ _ _ _ _) (.trans (flipC_spec walkC (encode a) (encode b))
          (.congr (.congr (.refl L) hb) ha)))

theorem program_twice (t : Tree) :
    Red (program •ₜ (program •ₜ encode t)) (encode t) := by
  have h := executes (mirror t)
  rw [mirror_twice] at h
  exact .trans (.congr (.refl program) (executes t)) h

#print axioms mirror_twice
#print axioms executes
#print axioms program_twice

def render : Term → String
  | L => "△"
  | ap f L => render f ++ " △"
  | ap f a => render f ++ " (" ++ render a ++ ")"

-- Export the exact term in the theorem, for byte comparison with the compiler.
#eval IO.FS.writeFile "mirror.tree" (render program)
