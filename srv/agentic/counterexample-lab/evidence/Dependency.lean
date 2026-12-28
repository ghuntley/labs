import Std
open IO.FS
def lib := "memberbook-edition/language/modules/"
def run (id : String) := "stdlw-runs/" ++ id ++ "/"
def out (id : String) := run id ++ "output"
def exact (p s : String) : IO Unit := do
  unless (← readBinFile p).data == s.toUTF8.data do throw (IO.userError p)
def eqFile (p q : String) : IO Unit := do
  unless (← readBinFile p).data == (← readBinFile q).data do throw (IO.userError p)
def success (id : String) : IO Unit := do
  let log := "stdlw-logs/" ++ id ++ "/"
  exact (log ++ "stdout") ""
  exact (log ++ "stderr") ""
  exact (log ++ "exit") "0\n"
def check (id graph input : String) : IO Unit := do
  success id
  eqFile (run id ++ "Test.tdag") graph
  eqFile (run id ++ "input") input


def refusal (id : String) : IO Unit := do
  let log := "stdlw-logs/" ++ id ++ "/"
  exact (log ++ "exit") "1\n"
  exact (log ++ "stderr") "type mismatch\n"
  exact (log ++ "stdout") ""
  if ← System.FilePath.pathExists (out id) then throw (IO.userError id)

def thaw (id pair graph : String) : IO Unit := do
  eqFile (run id ++ "StateDelta.tdag") graph
  eqFile (run id ++ "prior") (out ("freeze" ++ pair.take 1))
  eqFile (run id ++ "input") (out ("freeze" ++ pair.drop 1))

def main : IO Unit := do
  let original := lib ++ "StateDelta.tdag"
  success "freezeR"
  eqFile (run "freezeR" ++ "input") "stdlw-use/Old.seed"
  for g in ["RecordTokens.tdag","StateParse.tdag"] do eqFile (run "freezeR" ++ g) (lib ++ g)
  eqFile (out "freezeR") (out "freezeU")
  check "cleanR" (lib ++ "Unified.tdag") "stdlw-use/Old.seed"
  check "irR" (lib ++ "UnifiedIR.tdag") "stdlw-use/Old.seed"
  thaw "recoveredUR" "UR" original
  success "recoveredUR"
  exact (out "recoveredUR") "SEED1\n=\n=\n=\n=\n"
  exact "stdlw-inputs/joinUR" ((← readFile (out "irU")) ++ "\n" ++ (← readFile (out "recoveredUR")))
  check "mergeUR" (lib ++ "MergeIR.tdag") "stdlw-inputs/joinUR"
  eqFile (out "mergeUR") (out "irR")
  check "bodyUR" (lib ++ "Backend.tdag") (out "mergeUR")
  check "graphUR" (lib ++ "LinkGraph.tdag") (out "bodyUR")
  eqFile (out "graphUR") (out "cleanR")
  check "answerUR" (out "graphUR") "stdlw-inputs/sample"
  exact (out "answerUR") "restored\n"
  IO.println "Return to checked U after V refusal agrees with fresh IR, graph and execution"
  let altered := "stdlw-faultBuild/product/product.tdag"
  eqFile "stdlw-faultBuild/modules/StateDelta.seed" "stdlw-fault/StateDelta.seed"
  for f in ← System.FilePath.readDir "stdlw-build/modules" do
    unless f.fileName == "StateDelta.seed" do
      eqFile f.path.toString ("stdlw-faultBuild/modules/" ++ f.fileName)
  let compact := fun (s : String) => String.join (s.split (·.isWhitespace))
  let clean := compact (← readFile (lib ++ "StateDelta.seed"))
  let fault := compact (← readFile "stdlw-fault/StateDelta.seed")
  unless clean != fault && clean.replace "(stateIndependentchanged(deltaBodyfresh))" "yes" == fault do
    throw (IO.userError "mutation")
  for (t,dir) in [("UV","use"),("PQ","cut")] do
    for (rev,side) in [(t.take 1,"Old"),(t.drop 1,"New")] do
      let src := "stdlw-" ++ dir ++ "/" ++ side ++ ".seed"
      let id := "freeze" ++ rev
      success id
      eqFile (run id ++ "input") src
      for name in ["RecordTokens.tdag","StateParse.tdag"] do eqFile (run id ++ name) (lib ++ name)
      for (op,g) in [("ir","UnifiedIR"),("clean","Unified")] do
        let key := op ++ rev
        eqFile (run key ++ "input") src
        eqFile (run key ++ "Test.tdag") (lib ++ g ++ ".tdag")
        if side == "New" then refusal key else success key
    thaw ("direct" ++ t) t original
    refusal ("direct" ++ t)
    thaw ("fault" ++ t) t altered
    success ("fault" ++ t)
    exact (out ("fault" ++ t)) ("SEED1\n:++\nv+\n" ++ (if t == "UV" then "=\n=\n=\n" else "=\n"))
    IO.println (t ++ " mismatch preserved, mutant skipped caller")
  thaw "faultXY" "XY" altered
  success "faultXY"
  exact (out "faultXY") "SEED1\n:++\nv+\n=\n=\n=\n"
  exact "stdlw-inputs/joinShadow" ((← readFile (out "irX")) ++ "\n" ++ (← readFile (out "faultXY")))
  check "mergeShadow" (lib ++ "MergeIR.tdag") "stdlw-inputs/joinShadow"
  eqFile (out "mergeShadow") (out "irY")
  IO.println "Shadow reuse changes the marker but reconstructs identical IR"
