// The library: TempleOS documentation retold in brief, written in DolDoc.
// Each page lists the ::/Doc files it draws on. Links: D:page, G:program, R:command.

const P = (id, shelf, title, src, body) => ({ id, shelf, title, src: src.split(' '), body: body.trim() });

export const SHELVES = ['Begin here', 'HolyC', 'The system', 'DolDoc & graphics', 'Files & disks', 'Sound & time', 'Design'];

export const DOCS = [
P('welcome', 0, 'Welcome', 'Welcome Start HelpIndex', `
$PURPLE$$TX+CX,"Welcome to TempleOS"$$FG$

TempleOS is a 64-bit, multicore operating system for recreational programming, written single-handedly by Terry A. Davis. Everything runs in ring 0 with one shared address map. Tasks cooperate instead of being pre-empted.

Its aim is simplicity. Kernel, compiler, graphics library and tools together come to roughly a hundred thousand lines. Hello World is one line, and three lines put graphics on the screen.

$GREEN$"It's a kayak, not a Titanic."$FG$ A mistake can crash it, and a reboot takes moments. Terry compared it with the home computers of the 1980s, where programming was the point.

$TR,"Where to go first"$
$ID,2$
$LK,"The Charter",A="D:charter"$  why a temple
$LK,"The command line",A="D:cmdline"$  or $LK,"open the shell",A="G:shell"$
$LK,"HolyC in five minutes",A="D:holyc"$
$LK,"Consult the oracle",A="G:oracle"$
$LK,"Wander AfterEgypt",A="G:egypt"$
$ID,-2$
$TR,"Keys that work everywhere"$
$ID,2$
<F1> help    <CTRL-m> personal menu
<ESC> save and exit    <SHIFT-ESC> abort
<SPACE> acts as left click, <ENTER> as right click
<F7> a word    <SHIFT-F7> a passage
<F6> a song    <SHIFT-F6> a doodle
$ID,-2$`),
P('charter', 0, 'The Charter', 'Charter God', `
$PURPLE$$TX+CX,"The TempleOS Charter"$$FG$

Terry asked why Solomon's temple was built. His answer: a direction to look, a place for meditation and offerings, a community centre, a home for beauty. He admired people who gave their spare hours to gold leaf, stained glass and illuminated books.

TempleOS was meant to be such a place in software, where offerings are made and an oracle is consulted.

$RED$1 Kings 6:21$FG$ So Solomon overlaid the house within with pure gold: and he made a partition by the chains of gold before the oracle.

$TR,"The rules of the house"$
$ID,2$
* 640 by 480 pixels in 16 colours, for all time. Graphics should be done in the open, never hidden inside a GPU.
* One voice of sound, like a simple MIDI tone.
* Compatibility may be broken in pursuit of a perfect temple.
* The model is the Commodore 64: no network, simple, and made for writing programs.
$ID,-2$

$LK,"Visit the oracle",A="G:oracle"$`),
P('about', 0, 'About Terry A. Davis', 'AboutTempleOS Credits', `
$PURPLE$$TX+CX,"Terry A. Davis, 1969-2018"$$FG$

Terry Davis studied computer systems engineering and earned a master's in electrical engineering at Arizona State University. From 1990 to 1996 he worked at Ticketmaster on software, hardware and mechanical engineering, including its VAX operating system. He later designed a three-axis milling machine with its own CAD/CAM software and worked on FPGA image processing.

From 2003 he spent well over a decade building TempleOS alone: boot loader, kernel, compiler, assembler, editor, graphics and games. He placed all of it in the public domain.

$TR,"Credits he gave"$
$ID,2$
The standard font comes from FreeDOS. The heap design and LZW compressor recall his Ticketmaster years. The Runge-Kutta integrator follows Numerical Recipes. The random generator is Knuth's. John Carmack inspired the names Clamp, needle and haystack. Cody Rigby painted pixel art. The Bible text is the King James Version.
$ID,-2$

This game is an independent tribute. It borrows the ideas, the melodies and the shapes of TempleOS and rebuilds them for the browser.`),
P('features', 0, 'Features & requirements', 'Features Requirements Install Upgrade', `
$PURPLE$Features$FG$
* Ring-0, identity-mapped, multitasking kernel with master and worker cores. A task switch takes about half a microsecond.
* A true compiler for HolyC, just-in-time or ahead-of-time.
* 640x480 VGA in 16 colours with a 2D and 3D library.
* One document format for source, help and the command line, holding pictures, links and trees.
* An adaptive differential-equation solver for game physics.
* AutoComplete with a dictionary, a file manager, profiler, diff and merge.
* PC speaker music, a composer and many hymns.

$PURPLE$Requirements$FG$
An x86-64 PC, 512 MB of RAM, VGA, a PC speaker, ATA disks. No GPU, sound card, network, USB storage or printer. Knowing C helps.

$PURPLE$Installing$FG$
The ISO boots as a live CD. Most people run it in a virtual machine. To upgrade, boot the new disc, install over the old drive and run BootHDIns.`),
P('cmdline', 0, 'The command line', 'CmdLineOverview Streams Customize', `
$PURPLE$The command line$FG$

Each line you type goes straight to the compiler. End statements with a semicolon.

$GREEN$>2*21;$FG$
ans=0x2A=42
$GREEN$>Dir;$FG$            no arguments, no parentheses
$GREEN$>Cd("::/Demo");;$FG$
$GREEN$>#include "Games/Talons"$FG$

Paths use forward slashes. ':' is the boot drive and '~' is home. Files ending in .Z are compressed.

There are no byte streams in the Unix sense. Output lands at the cursor inside a live document, so results can hold links and pictures.

Try it: $MA,"Dir;",LM="Dir;"$  $MA,"2\`16;",LM="2\`16;"$  $MA,"Hello",LM="\\"Hello World\\\\n\\";"$`),
P('tips', 0, 'Tips', 'Tips KeyAlloc StandBy', `
$PURPLE$Tips$FG$
* Reboot whenever you like, except during a disk write. Writes are not cached.
* Seed() makes Rand() repeatable, so a favourite game can be replayed.
* 64-bit values are the fastest for the compiler.
* <ALT-m> maximises, <ALT-v> and <ALT-h> tile windows. Define your own keys in MyPutKey().
* Keep a second bootable partition. A syntax error in a start-up file stops that partition booting.
* <CTRL-m> opens the personal menu, <CTRL-l> inserts a link or macro, <CTRL-r> draws a sprite, <CTRL-t> shows the raw markup.
* <CTRL-ALT-c> breaks a running program. <CTRL-ALT-n> moves to the next window.`),
P('faq', 0, 'Questions & answers', 'FAQ', `
$PURPLE$Frequently asked$FG$
$TR,"Why public domain?"$
$ID,2$Terry wrote it himself and wanted it free of any licence at all.$ID,-2$
$TR,"Is it built on Linux or GCC?"$
$ID,2$No. It began in real-mode DOS with an assembler and grew its own compiler and boot loaders.$ID,-2$
$TR,"It has links. Is it a browser?"$
$ID,2$It is an operating system. Links point at files, symbols and lines of source.$ID,-2$
$TR,"Is the JIT an interpreter?"$
$ID,2$No. The real TempleOS compiles to machine code and uses no bytecode. (This game's little shell does interpret.)$ID,-2$
$TR,"Why is the first task called Adam?"$
$ID,2$Terry thought Adam a better name than "root" for the father of all tasks.$ID,-2$
$TR,"Is Fs the file system? Is Bt() BitTorrent?"$
$ID,2$Fs is the FS segment register, which points at the current task. Bt() is bit test.$ID,-2$
$TR,"Are .Z files encrypted?"$
$ID,2$Only compressed, one file at a time.$ID,-2$
$TR,"Where are the object files?"$
$ID,2$There are none, and no linker.$ID,-2$
$TR,"How fast is the screen?"$
$ID,2$Just under 30 frames a second.$ID,-2$`),

P('holyc', 1, 'HolyC', 'HolyC HelloWorld', `
$PURPLE$$TX+CX,"HolyC"$$FG$
"More than C and less than C++."

$TR,"Types"$
$ID,2$U0 is void and truly has zero size. I8 to I64 are signed, U8 to U64 unsigned, F64 is the only float.$ID,-2$
$TR,"Printing"$
$ID,2$A bare string prints: $GREEN$"Score:%d\\n",score;$FG$ A lone character constant prints too. 'ABC' packs several characters into one integer.$ID,-2$
$TR,"No main()"$
$ID,2$Statements outside functions run in order as the file loads.$ID,-2$
$TR,"Calls"$
$ID,2$Default arguments may sit anywhere: Test(,3). Calls without arguments need no parentheses. Take an address with &Fun.$ID,-2$
$TR,"Operators"$
$ID,2$The backtick raises to a power. Shifts bind tighter than multiply, and & ^ | bind tighter than + and -. Comparisons chain: if (13<=age<20). There is no ?: operator.$ID,-2$
$TR,"Switch"$
$ID,2$case 4...7: matches a range. A bare case: counts on from the last. start: and end: wrap shared code around a group of cases.$ID,-2$
$TR,"Classes"$
$ID,2$class replaces struct. Members can carry metadata such as a form layout. Casts are postfix: p(U8 *).$ID,-2$
$TR,"Exceptions"$
$ID,2$try { throw('Oops'); } catch PutExcept; The code is up to eight characters in Fs->except_ch.$ID,-2$
$TR,"Left out"$
$ID,2$No continue, no typedef, no function-like macros, no type checking.$ID,-2$

$LK,"Practise in the shell",A="G:shell"$`),
P('compiler', 1, 'The compiler', 'CompilerOverview PreProcessor Directives Options ScopingLinkage Lex', `
$PURPLE$The compiler$FG$
Just-in-time mode compiles each function into heap memory, ready to run. Ahead-of-time mode builds the kernel and the compiler itself into .BIN files, with no object files or linker.

The preprocessor lives inside the lexer. $GREEN$#exe { }$FG$ runs code during compilation and can write more source with StreamPrint(). Even __LINE__ and __FILE__ are defined that way. Because the lexer looks one token ahead, a Cd() before an #include takes two semicolons.

Symbols go into the current task's table and shadow older ones. Option() tunes warnings and where globals are stored. Your own programs can borrow the lexer to parse text.`),
P('asm', 1, 'Assembler', 'Asm', `
$PURPLE$Assembler$FG$
x86-64 assembly sits inline in asm { } blocks. Operand sizes are written out: MOV RAX,U64 [RBP]. Labels ending in two colons are exported, @@labels are local, and DU8 lays down bytes. IMPORT names outside symbols. Some opcodes were renamed to keep the assembler simple, and 16-bit support is just enough for boot loaders.`),
P('print', 1, 'Print formats', 'Print Define DbgFunSeg', `
$PURPLE$Print formats$FG$
%d integer  %X hex  %c characters  %s string  %f float
%,d groups thousands. %5hc repeats a character. %D and %T print dates and times. %z picks from a list. %p names the function a pointer falls in.

Define lists are named strings kept in the symbol table, such as the list of colour names.`),
P('debug', 1, 'Debugging & profiling', 'DbgOverview Profiler HeapDbg', `
$PURPLE$Debugging$FG$
A fault, Dbg() or <CTRL-ALT-d> drops into the debugger. G; resumes. U() disassembles memory and Uf("Name") a whole function. S; single-steps and B() sets a breakpoint.

The profiler samples the instruction pointer a thousand times a second. Prof; starts it and ProfRep; reports where the time went.`),
P('quirks', 1, 'Quirks', 'Quirks CutCorners', `
$PURPLE$Quirks and cut corners$FG$
* Stacks have a fixed size. Put large arrays on the heap.
* switch always builds a jump table, so avoid sparse ranges.
* Don't goto out of a try block.
* MemCpy only copies forward.
* The last writer of a shared file wins.
* Postfix casts were chosen because they keep the compiler clean.
Terry cut such corners on purpose, to keep legacy clutter out.`),

P('tasks', 2, 'Adam, Seth & tasks', 'Job Windows Frame', `
$PURPLE$Tasks$FG$
Task, process and thread are one thing. The FS register always points at the current task, called Fs.

$TR,"Adam"$
$ID,2$The father of all tasks, and immortal. Code compiled by Adam lives for the whole session.$ID,-2$
$TR,"Seth"$
$ID,2$Each core has its own immortal executive task, named for Adam's son.$ID,-2$
$TR,"Children"$
$ID,2$Spawn() and PopUp() start helpers that die with their parent. TaskRep; lists them.$ID,-2$
$TR,"Jobs"$
$ID,2$One task asks another for work through a queue: feed input, post a message, run source, call a function or spawn.$ID,-2$
$TR,"Windows"$
$ID,2$One window per task, and only on core 0. Pop-ups are child tasks.$ID,-2$`),
P('multicore', 2, 'Multicore & bits', 'MultiCore Bit Que Hash', `
$PURPLE$Multicore$FG$
Core 0 is in charge and hands jobs to the others with JobQue() or Spawn(). The scheduler never migrates a task. Talons splits its terrain across cores.

$PURPLE$Building blocks$FG$
Bit operations Bt, Bts, Btr and Btc are atomic, with locked forms for several cores. Queues are circular doubly linked lists. Every task keeps a hash table of symbols and looks in its parent's table when a name is missing.`),
P('memory', 2, 'Memory', 'MemOverview Pags', `
$PURPLE$Memory$FG$
Addresses are identity mapped, so a pointer is a physical address and every task on every core can read it. Nothing is paged to disk.

Code lives in the lowest 2 GB, within reach of a relative call. Data from MAlloc() can live anywhere. Each task owns heaps that are freed when it dies. MSize() tells how much a block really holds.`),
P('boot', 2, 'Booting', 'Boot Once GuideLines', `
$PURPLE$From power-on to prompt$FG$
The BIOS loads a 16-bit boot sector, which loads the kernel. The kernel, under 640 KB, switches to 64-bit mode and starts Adam. Adam compiles ::/StartOS.HC, then your ~/MakeHome.HC. Once() stores code to run a single time at the next boot.

$TR,"The directories"$
$ID,2$/Kernel  the core, compiled ahead of time
/Compiler  the HolyC compiler
/Adam  the rest of the system, compiled at every boot
/Apps  applications with Load, Run and Install
/Demo  examples and games
/Doc  documentation
/Home  your own files$ID,-2$`),
P('input', 2, 'Keys, mouse & messages', 'CharOverview KeyDev Mouse Msgs InFile Menus NewASCII Comm', `
$PURPLE$Input$FG$
Characters are 8-bit. Code 5 marks the saved cursor, 28 is Shift-Esc and 31 a shifted space. Keys pass down a chain of handlers ordered by priority.

ms.pos.x, ms.pos.y and ms.pos.z give the mouse and wheel directly, or GetMsg() delivers events with two arguments each.

InFiles type for you; the guided tour is one. Pull-down menus are declared as text: File { Save(,'S'); }. An old serial port driver survives in the docs, beside a sketch for a unified key code.`),
P('glossary', 2, 'Glossary', 'Glossary DemoIndex', `
$PURPLE$Terry's abbreviations$FG$
AOT ahead of time · JIT just in time · AC AutoComplete · Bttn button · Cnt count · Dbg debug · DC device context · Dft default · Drv drive · Dsk disk · Glbl global · Gr graphics · Que queue · Scrn screen · Src source · Stk stack · Snd sound · Win window.

Fs is the current task and Gs the current core.`),

P('doldoc', 3, 'DolDoc', 'DolDoc DolDocOverview Widget StdOutTask HelpSystem', `
$PURPLE$$TX+CX,"DolDoc"$$FG$
Every document, source file and terminal is a DolDoc. Commands sit between dollar signs; two dollar signs make one.

$RED$Colour$FG$, $UL,1$underline$UL,0$, $IV,1$inverse$IV,0$ and $BK,1$blink$BK,0$.
$LK,"A link",A="D:welcome"$   $MA,"A macro",LM="Beep;"$   $BT,"A button",LM="\\"Clicked\\\\n\\";"$
$SO,"<Song>",A="5qCDEFGAB"$
$TR,"A tree"$
$ID,2$Trees fold away. The whole help index is built from #help_index tags in the source.$ID,-2$

In memory a document is a ring of entries. Press <CTRL-t> (<ALT-t> or the Plain text button here) to see the markup of this page.`),
P('editor', 3, 'Editor & AutoComplete', 'EdPullDown AutoComplete FileMgr FileMgrPullDown', `
$PURPLE$Editor$FG$
<CTRL-s> save, <CTRL-f> find, <F3> find next, <CTRL-g> go to line, <CTRL-y> delete line, <F5> run the file.

AutoComplete, the grey panel at the right, gathers every word in the source tree and offers completions, jumps to definitions and dictionary entries.

The file manager (<CTRL-d>) shows drives as a tree. 'r' renames, 'd' makes a directory, <F5> runs.`),
P('graphics', 3, 'Graphics', 'GraphicsOverview GRFiles Transform TextBase Ctrls D3', `
$PURPLE$Graphics$FG$
The window manager redraws 30 times a second and calls each task's Fs->draw_it. A device context, CDC, carries colour and pen thickness. DCAlias() gives you one on the persistent screen layer.

GrPlot, GrLine, GrRect, GrCircle, GrFloodFill and GrPrint do the drawing. A 4x4 fixed-point matrix rotates and scales in 3D. ROP_COLLISION counts overlapping pixels, which many games use for hit tests.

Underneath lies an 80 by 60 text grid. Sliders and buttons are CCtrl callbacks. CD3 holds a 3D point.

$LK,"See the demos",A="G:demos"$`),
P('sprites', 3, 'Sprites', 'Sprite Resource SpriteMain SpriteEd SpriteEdText SpriteSideBar SpriteBitMap', `
$PURPLE$Sprites$FG$
<CTRL-r> opens the sprite editor inside any document. A sprite is an ordered list of elements: colours, lines, polygons, flood fills, bitmaps, text and even lit 3D meshes. The side bar reorders them. Sprite3() draws one, and the data is stored in the same file as the code.`),
P('ode', 3, 'Physics with ODEs', 'ODE', `
$PURPLE$Springs and masses$FG$
CMathODE integrates ordinary differential equations with an adaptive Runge-Kutta step, for games rather than science. Give it masses and springs and write a derivative function for extra forces.

$LK,"Mass Spring",A="G:massspring"$  $LK,"Whap",A="G:whap"$  $LK,"Rocket",A="G:rocket"$  $LK,"Span",A="G:span"$`),

P('redsea', 4, 'The RedSea file system', 'RedSea BlkChain Reliability FileLowLevel', `
$PURPLE$RedSea$FG$
A 64-bit file system with one 512-byte sector per cluster, 64-byte directory entries and an allocation bitmap in place of a FAT. Each file occupies one unbroken run of sectors, so it loads in a single read and cannot grow afterwards. Names run to 37 characters.

Terry likened it to the simplest tax form: small enough that a hobbyist can understand every byte.`),
P('files', 4, 'File tools & compression', 'FileUtils TOSZ', `
$PURPLE$File tools$FG$
Masks accept * and ?, several patterns split by ';', and '!' to exclude: "/Demo/*.HC*;*.DD*". Flags such as +r recurse. Files ending in .Z use LZW compression, and the small TOSZ utility unpacks them elsewhere.`),

P('sound', 5, 'Sound & music', 'Snd', `
$PURPLE$Sound$FG$
Snd(ona) plays one tone. An ona counts semitones; 60 is concert A at 440 Hz and 0 is silence.

Play() reads a melody: letters A to G, a digit for the octave, w h q e s for lengths, t for triplets, a dot for half as long again, # and b, R for rest. music.tempo is in beats per second.

$SO,"<Scale>",A="4eCDEFGAB5C"$   $LK,"Open the JukeBox",A="G:jukebox"$   $LK,"Compose",A="G:psalmody"$`),
P('time', 5, 'Time & dates', 'Date TimeDate TimeJiffy TimeCycles TimeHPET', `
$PURPLE$Time$FG$
A CDate is 64 bits: days since year 0 in the high half and the fraction of a day in the low half. tS gives seconds as a float. A jiffy is one millisecond tick. The CPU cycle counter and the HPET serve finer needs, and the oracle draws on their jitter.`),

P('simple', 6, 'Why so simple', 'Strategy WhyNotMore', `
$PURPLE$Decisions that keep it simple$FG$
Terry capped the system near 100,000 lines for good. Scaling down, he argued, removes whole categories of work: no linker, no permissions, no memory protection.

In his comparison Linux is a semi-truck with twenty gears, Windows is a car and TempleOS is a motorcycle: lean too far and it falls over.

One driver serves each kind of device, through the old I/O ports every PC still emulates. Modern PCI hardware would need many times the code.`),
P('pc', 6, 'The Standard TempleOS PC', 'StdTempleOSPC', `
$PURPLE$The Standard TempleOS PC$FG$
Terry imagined a machine fixed for generations: simple high-speed serial ports anyone could talk to from a terminal, mice with two buttons and a wheel, and a full tower measuring 2.5 by 1.5 by 1.5, the proportions of the Ark of the Covenant, perhaps decorated with stained glass.

That computer stands in this temple. $LK,"Sit down at it",A="G:shell"$`),
P('history', 6, 'Change log', 'ChgLog', `
$PURPLE$A short history$FG$
2003  Work begins. Early names were the J Operating System and LoseThos.
2012  SparrowOS.
2013  Renamed TempleOS. AfterEgypt ships among the apps.
2017  Version 5.03, the last numbered release. AfterEgypt had left the distribution at 5.00.

Some programs changed names along the way: TimeOut became Titanium, EagleDive became Talons, BugBird became FlapBat, BulgeBomber became BomberGolf, ChessNet became TreeCheckers and MusicOrgan became Psalmody.
The source remains in the public domain.`),
];
export const docById = id => DOCS.find(d => d.id === id);
export const docForFile = f => DOCS.find(d => d.src.includes(f.replace(/^.*\//, '').replace(/\.(DD|HC)(\.Z)?$/, '')));
