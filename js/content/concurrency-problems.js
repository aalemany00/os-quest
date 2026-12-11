export default {
  id: "concurrency-problems",
  icon: "⚠️",
  title: "Concurrency Problems",
  description: "The two kinds of non-deadlock bugs (atomicity and order violations), what deadlock actually requires, and how to prevent, avoid, or detect it.",
  readings: [
    { kind: "chapter", chapter: 32, title: "Common Concurrency Problems", file: "threads-bugs.pdf" },
    { kind: "slides", title: "Lecture 9 — Concurrency Problems (PreClass)", file: "TCSS 422 Lecture 9 Concurrency Problems - PreClass.pptx" },
  ],
  notes: [
    {
      heading: "Most concurrency bugs aren't deadlock",
      body: "A real-world study of MySQL, Apache, Mozilla, and OpenOffice (Lu et al., 2008) found 105 fixed concurrency bugs: 74 non-deadlock, 31 deadlock. Non-deadlock bugs are the majority, and 97% of THOSE are one of exactly two patterns: atomicity violations and order violations. Knowing these two patterns by name is most of the battle for spotting them in real code.",
    },
    {
      heading: "Atomicity violation — a check and a use that should be one step",
      body: "MySQL bug: Thread 1 runs `if (thd->proc_info) fputs(thd->proc_info, ...);` while Thread 2 runs `thd->proc_info = NULL;`. The programmer assumed the check and the use would happen as one atomic unit — but if Thread 2's NULL-assignment lands in the gap between Thread 1's check and its use, Thread 1 dereferences a NULL pointer and crashes. Formally: 'the desired serializability among multiple memory accesses is violated — a code region is intended to be atomic, but the atomicity is not enforced.' The fix is exactly what you'd expect: wrap both the check-and-use in Thread 1 and the assignment in Thread 2 with the SAME lock.",
    },
    {
      heading: "Order violation — a desired order that isn't enforced",
      body: "Mozilla bug: Thread 1 runs `mThread = PR_CreateThread(mMain, ...);`; Thread 2's `mMain()` immediately reads `mThread->State`. The programmer assumed Thread 1's assignment would always happen before Thread 2's read — but if Thread 2 runs first, `mThread` is still NULL and it crashes. Formally: 'the desired order between two (groups of) memory accesses is flipped — A should always execute before B, but the order is not enforced.' The fix is NOT a lock (a lock only gives mutual exclusion, not ordering) — it's a condition variable plus an explicit state flag (e.g. `mtInit`), with Thread 2 doing `while (mtInit == 0) pthread_cond_wait(&mtCond, &mtLock);` before it touches `mThread`.",
    },
    {
      heading: "Deadlock: the simplest case",
      body: "Thread 1 does `lock(L1); lock(L2);` while Thread 2 does `lock(L2); lock(L1);`. If Thread 1 grabs L1 and then a context switch happens before it gets L2, and Thread 2 grabs L2 and then wants L1 — both threads now wait forever for a lock the other one holds. Deadlock exists among a set of processes/threads if every one of them is waiting for an event (here, a lock release) that only another member of the set can cause. The dependency graph has a CYCLE — that cycle is the signature of deadlock.",
    },
    {
      heading: "Why deadlock happens even to careful programmers",
      body: "Two realistic causes beyond simple carelessness: (1) large codebases have deep, hidden cross-component dependencies (the VM system needs the file system to page in a block; the file system needs memory from the VM system to hold it) that aren't obvious locally. (2) Encapsulation actively hides locking order: Java's `Vector.AddAll()` must lock both vectors internally; `v1.AddAll(v2)` locks v1 then v2, but a concurrent `v2.AddAll(v1)` locks v2 then v1 — a deadlock that's invisible from either call site, because neither caller can see the other's lock order.",
    },
    {
      heading: "The four conditions — ALL of them are required",
      body: "(1) Mutual exclusion — a resource can be held by only one thread at a time. (2) Hold-and-wait — a thread holds a resource it already has while waiting for another. (3) No preemption — a resource can't be forcibly taken away from the thread holding it. (4) Circular wait — a cycle of threads, each holding something the next one in the cycle wants. Break ANY single one of these four and deadlock becomes impossible — which is exactly how each prevention technique works: each one targets exactly one condition.",
    },
    {
      heading: "Prevention, one condition at a time",
      body: "Attack mutual exclusion: eliminate locks altogether (use processes instead of threads, like Chrome's one-process-per-tab model — crashes stay isolated), or build lock-free data structures from atomic instructions like TestAndSet. Attack hold-and-wait: acquire every lock you'll need atomically up front, behind one big 'guard lock' — correct, but it collapses concurrency back down, since it's really just one giant critical section. Attack no preemption: use `pthread_mutex_trylock()` (try once, fail immediately if unavailable) or `pthread_mutex_timedlock()` (try, but give up after a timeout) instead of a blocking lock — if you can't get everything you need, back off and release what you already hold. Attack circular wait: impose a single total ORDER on lock acquisition everywhere in the program (always L1 before L2 before L3, never any other order, anywhere) — this is the most practical and most commonly used of the four.",
    },
    {
      heading: "Avoidance: a scheduler that already knows the lock plan",
      body: "If the scheduler knows in advance which locks each thread will need, it can choose a RUN ORDER that simply never creates the dangerous overlap — e.g. never co-schedule two threads that each want a lock the other will be holding. This avoids deadlock without touching the locking code at all, but it requires global knowledge of every thread's future lock usage, which is rarely available in practice — it mostly matters for highly specialized or safety-critical schedulers.",
    },
    {
      heading: "Detect and recover: just let it happen occasionally",
      body: "Instead of preventing deadlock, periodically build a resource-allocation graph (who holds what, who's waiting for what) and check it for cycles. No cycle = no deadlock. If a cycle IS found, the system preempts a resource — forcibly takes it from one of the deadlocked processes to break the cycle (or in the extreme case, just reboots). This trades a (hopefully rare) disruptive recovery for not having to restrict every lock in the system. Many real database systems use exactly this strategy, since full prevention can be too restrictive for their workloads. Checking is expensive (it means walking the whole graph of processes and resources), so it's run only as often as the actual deadlock risk and cost justify.",
    },
    {
      heading: "Reading a resource-allocation graph: a cycle isn't always deadlock",
      body: "Draw it as circles (processes) and rectangles (resource types, each holding one dot per instance it has). An arrow from a process to a resource means 'requesting'; an arrow from a resource to a process means 'holding one instance of it'. With single-instance resources, a cycle always means deadlock. But once a resource type has multiple instances, a cycle is still NECESSARY for deadlock but no longer SUFFICIENT — you also have to check whether every process holding something inside the cycle is itself stuck waiting. If even one process holds an instance but isn't waiting on anything, it can run to completion and release that instance, which can feed the next process in the cycle and unwind the whole thing. Only when every holder in the cycle is also itself a blocked requester does the cycle become a genuine deadlock — that's the real test, not just 'is there a cycle'.",
    },
  ],
  blocks: [
    {
      type: "flashcards",
      id: "cp-flash",
      title: "Concurrency Problems Vocabulary",
      cards: [
        { front: "Atomicity violation", back: "A code region was intended to execute as one atomic unit (e.g. check-then-use of a shared variable), but another thread's access lands in the middle, breaking the assumption. Fixed by wrapping the whole region in one lock." },
        { front: "Order violation", back: "A desired order between two memory accesses (A must happen before B) isn't enforced, so B can run before A ever happens. A lock alone can't fix this — it needs a condition variable + state flag to actually enforce the order." },
        { front: "Deadlock", back: "Exists among a set of threads/processes when every one of them is waiting for an event (e.g. a lock release) that only another member of the set can cause — the dependency graph has a cycle." },
        { front: "The 4 conditions for deadlock (all required)", back: "Mutual exclusion, hold-and-wait, no preemption, circular wait. Breaking even one of the four makes deadlock impossible." },
        { front: "Mutual exclusion (deadlock condition)", back: "A resource can be held by only one thread at a time (e.g. a lock)." },
        { front: "Hold-and-wait (deadlock condition)", back: "A thread holds a resource it already has while waiting to acquire another." },
        { front: "No preemption (deadlock condition)", back: "A resource can't be forcibly taken away from the thread currently holding it." },
        { front: "Circular wait (deadlock condition)", back: "A cycle of threads, each holding a resource the next thread in the cycle is waiting for." },
        { front: "Prevention via total lock ordering", back: "Always acquire locks in the same global order everywhere in the program (e.g. always L1 before L2 before L3) — the most practical way to eliminate circular wait." },
        { front: "pthread_mutex_trylock()", back: "Tries to acquire a lock once and returns immediately (success or failure) instead of blocking — lets a thread back off and release what it holds rather than deadlock (attacks 'no preemption')." },
        { front: "Guard lock (hold-and-wait prevention)", back: "Acquire ALL the locks you'll need for an operation atomically, behind one big lock — correct, but reduces the whole operation back to one large critical section, hurting concurrency." },
        { front: "Deadlock avoidance (scheduler-based)", back: "If the scheduler knows in advance which locks each thread needs, it can choose a run order that never creates the dangerous overlap — avoids deadlock without changing any locking code, but needs full advance knowledge of lock usage." },
        { front: "Deadlock detect-and-recover", back: "Periodically check the resource-allocation graph for a cycle; if found, preempt a resource (or reboot) to break it. Used by many real database systems instead of strict prevention." },
        { front: "Resource-allocation graph", back: "A graph showing which process holds which resource and which process is waiting for which resource. A CYCLE in this graph means deadlock." },
      ],
    },
    {
      type: "matching",
      id: "cp-prevention-match",
      title: "Match the Prevention Technique to the Condition It Attacks",
      pairs: [
        { term: "Use processes instead of threads, or lock-free atomic instructions", def: "Attacks mutual exclusion — eliminates the exclusively-held lock altogether." },
        { term: "One big 'guard lock' around all needed locks", def: "Attacks hold-and-wait — acquires everything atomically up front, at the cost of concurrency." },
        { term: "pthread_mutex_trylock() / timedlock()", def: "Attacks no preemption — lets a thread back off instead of blocking forever when it can't get a lock." },
        { term: "A single total ordering on all lock acquisition", def: "Attacks circular wait — the most practical and commonly used prevention technique." },
        { term: "Resource-allocation graph + cycle check", def: "Not prevention at all — this is detect-and-recover, done periodically instead of restricting locking up front." },
      ],
    },
    {
      type: "ordering",
      id: "cp-atomicity-order",
      title: "The MySQL Atomicity-Violation Bug, Step by Step",
      prompt: "Put these steps in the order that produces the crash.",
      steps: [
        "Thread 1 checks: if (thd->proc_info) is true, so it proceeds toward the fputs() call",
        "Thread 1 is interrupted before it actually calls fputs()",
        "Thread 2 runs and sets thd->proc_info = NULL;",
        "Thread 1 resumes and calls fputs(thd->proc_info, ...) — but proc_info is now NULL",
        "fputs() dereferences a NULL pointer and crashes",
      ],
    },
    {
      type: "quiz",
      id: "cp-quiz",
      title: "Concurrency Problems Quiz",
      sampleSize: 6,
      questions: [
        {
          q: "According to the Lu et al. study of MySQL/Apache/Mozilla/OpenOffice, what's true of the concurrency bugs they found?",
          options: [
            "Almost all of them were deadlock bugs",
            "Non-deadlock bugs (74) outnumbered deadlock bugs (31), and 97% of the non-deadlock bugs were atomicity or order violations",
            "Only Mozilla had any concurrency bugs at all",
            "Deadlock and non-deadlock bugs were exactly equal in number",
          ],
          correctIndex: 1,
          explain: "105 total bugs: 74 non-deadlock, 31 deadlock — non-deadlock bugs are the majority, and the study found that atomicity and order violations account for 97% of the non-deadlock category.",
        },
        {
          q: "In the MySQL proc_info example, Thread 1 checks `if (thd->proc_info)` then calls `fputs(thd->proc_info, ...)`, while Thread 2 sets `thd->proc_info = NULL;`. What kind of bug is this?",
          options: [
            "An order violation — Thread 2 should run before Thread 1",
            "An atomicity violation — the check and the use were meant to happen as one atomic step, but Thread 2 can slip in between them",
            "A deadlock — both threads are waiting for each other",
            "Not a bug at all — this is correct code",
          ],
          correctIndex: 1,
          explain: "The programmer's implicit assumption was that checking non-NULL and then using the value would happen atomically. Without a lock around both operations, Thread 2 can set the field to NULL in the gap, and Thread 1 crashes.",
        },
        {
          q: "Why can't a plain mutex lock fix an order-violation bug like Thread 2 reading `mThread->State` before Thread 1 has created `mThread`?",
          options: [
            "Locks don't exist yet at this point in the course",
            "A lock only guarantees mutual exclusion (one thread at a time), not that one specific access happens before another — ordering needs a condition variable plus a state flag",
            "Locks only work for exactly two threads",
            "It can — any lock would fix this",
          ],
          correctIndex: 1,
          explain: "Mutual exclusion says nothing about WHICH thread goes first. The fix the textbook uses is a condition variable with an explicit state flag (mtInit), so Thread 2 can wait specifically for Thread 1's initialization to have already happened.",
        },
        {
          q: "Thread 1 runs lock(L1); lock(L2); and Thread 2 runs lock(L2); lock(L1);. Which deadlock condition would be eliminated by always acquiring locks in the same global order everywhere in the program?",
          options: [
            "Mutual exclusion",
            "Hold-and-wait",
            "Circular wait",
            "No preemption",
          ],
          correctIndex: 2,
          explain: "A consistent global lock order (e.g. always L1 before L2) means no cycle of 'waiting for the next thread's lock' can ever form — that's exactly the circular-wait condition, and it's the one total lock ordering targets.",
        },
        {
          q: "What does pthread_mutex_trylock() let a thread do that a normal blocking lock() call doesn't, and which deadlock condition does this attack?",
          options: [
            "It lets the thread skip acquiring the lock entirely; attacks mutual exclusion",
            "It lets the thread find out immediately if the lock is unavailable and back off (e.g. release what it already holds) instead of blocking forever; attacks no preemption",
            "It automatically resolves any deadlock that has already occurred",
            "It guarantees the thread gets the lock within 1 second",
          ],
          correctIndex: 1,
          explain: "trylock() returns immediately whether it succeeded or not. A thread that fails to get a second lock can choose to release the first one and retry, rather than holding it and blocking forever — this is what lets a thread avoid the 'no preemption' trap on itself.",
        },
        {
          q: "What does a cycle in a resource-allocation graph indicate, and what's the typical response in a detect-and-recover system?",
          options: [
            "Nothing — cycles are normal and ignored",
            "It indicates deadlock; the system preempts a resource (forces a process to release it) to break the cycle",
            "It indicates a data race, fixed by adding a lock",
            "It means a process has too many open files",
          ],
          correctIndex: 1,
          explain: "A cycle in the resource-allocation graph is the formal signature of deadlock — every process in the cycle is waiting on the next one. Detection periodically checks for this and, if found, preempts a resource to force the cycle open.",
        },
      ],
    },
    {
      type: "quiz",
      id: "cp-rag-quiz",
      title: "Reading a Resource-Allocation Graph: Cycle vs. Deadlock",
      sampleSize: 4,
      questions: [
        {
          q: "R1 has 2 instances: both are currently held, one by P1 and one by P3. R2 has 1 instance, held by P2. P2 is requesting R1 (both instances are busy). P1 is requesting R2 (already held by P2). P3 isn't requesting anything. Is there a cycle in this graph, and if so, where?",
          options: [
            "No cycle exists in this graph",
            "Yes: P2 requests R1, R1 is held by P1, P1 requests R2, R2 is held by P2 — that closes the loop",
            "Yes, but it's entirely contained within P3",
            "There are two separate, unrelated cycles",
          ],
          correctIndex: 1,
          explain: "Trace the arrows: P2 -> R1 (requesting), R1 -> P1 (P1 holds an instance), P1 -> R2 (requesting), R2 -> P2 (P2 holds the instance) — following those four arrows brings you back to P2, so that's a cycle.",
        },
        {
          q: "Despite that cycle, is this actually a deadlock?",
          options: [
            "Yes — any cycle in a resource-allocation graph always means deadlock, no exceptions",
            "No — P3 holds an R1 instance but isn't waiting on anything, so it can finish and release it; that freed instance satisfies P2, which then finishes and releases R2, which satisfies P1 — the cycle unwinds",
            "No — because R2 only has a single instance",
            "Yes — P1 and P2 are circularly waiting regardless of what P3 does",
          ],
          correctIndex: 1,
          explain: "With multiple instances per resource, a cycle shows the POTENTIAL for deadlock but doesn't guarantee it. P3 is holding a needed R1 instance but isn't itself blocked, so it can always run to completion and free that instance, which lets the rest of the cycle resolve one process at a time.",
        },
        {
          q: "Now suppose P3 ALSO starts requesting R2 (in addition to still holding its R1 instance), with everything else unchanged. Does this change whether it's a deadlock?",
          options: [
            "No change — it's still just a cycle, not a real deadlock",
            "Yes — now P3 is blocked on R2 too, so every process holding something in the cycle (P1 holds nothing, P3 holds R1, P2 holds R2) is also itself waiting on something else. Nobody can finish and release anything, so this IS deadlock",
            "No — adding another request can only make deadlock less likely",
            "Yes, but only P1 and P2 are actually deadlocked; P3 is unaffected",
          ],
          correctIndex: 1,
          explain: "Once P3 also waits on R2, there's no longer any process able to run to completion on its own: P1 waits on R2, P3 holds an R1 instance but now also waits on R2, and P2 holds R2 but waits on R1. Every holder is simultaneously a waiter, so nothing can ever unblock — genuine deadlock.",
        },
        {
          q: "What's the general lesson these two scenarios teach about resource-allocation graphs once a resource type can have more than one instance?",
          options: [
            "A cycle always means deadlock, exactly as in the single-instance case",
            "A cycle becomes necessary but no longer sufficient for deadlock — you still have to check whether every process holding a resource inside the cycle is itself unable to proceed",
            "Multiple instances make deadlock impossible entirely",
            "Cycles can only ever form when every resource has exactly one instance",
          ],
          correctIndex: 1,
          explain: "That's exactly the contrast between the two scenarios above: same cycle shape, but it's only a deadlock once every holder in it is also stuck waiting. Single-instance resources happen to make that condition automatic, which is why 'cycle = deadlock' is only a shortcut for that special case.",
        },
      ],
    },
    {
      type: "quiz",
      id: "cp-bugtype-quiz",
      title: "Naming the Bug: Atomicity or Order Violation?",
      sampleSize: 3,
      questions: [
        {
          q: "Thread A runs: `if (session->logFile != NULL) write_entry(session->logFile, msg);`. At the same time, Thread B (doing cleanup) runs: `session->logFile = NULL;`. If Thread B's assignment lands between Thread A's check and its use, Thread A dereferences a NULL pointer. What kind of bug is this?",
          options: [
            "An order violation — Thread B should always run before Thread A",
            "An atomicity violation — the check and the use were meant to happen as one uninterruptible step, but Thread B can slip in between them",
            "A deadlock between Thread A and Thread B",
            "Not a bug — this code is correct as written",
          ],
          correctIndex: 1,
          explain: "Thread A's check-then-use was implicitly assumed to be atomic. Without a lock held across both the check and the use (and across Thread B's assignment too), Thread B can break that assumption by running in the gap. Same shape as the MySQL proc_info bug, just different variable names.",
        },
        {
          q: "Thread A runs `settings = load_settings();` (allocating and filling in a struct). Thread B, starting around the same time, immediately runs `int n = settings->max_connections;`, assuming Thread A has already finished. If Thread B runs first, `settings` is still NULL (or garbage) and it crashes. What kind of bug is this?",
          options: [
            "An atomicity violation — the read and write should be combined into one step",
            "An order violation — Thread B needs Thread A's assignment to have already happened, but nothing enforces that one runs before the other",
            "A hold-and-wait deadlock condition",
            "Not a bug — load_settings() is presumably thread-safe",
          ],
          correctIndex: 1,
          explain: "This is a pure ordering problem: Thread B's correctness depends on Thread A's write having already occurred, but there's no mechanism forcing that order. A lock wouldn't fix this (mutual exclusion says nothing about who goes first) — it needs a condition variable plus a state flag that Thread B can wait on.",
        },
        {
          q: "Of these two bug types, which one is a condition variable specifically designed to solve, and why doesn't a plain mutex fix it?",
          options: [
            "The atomicity violation — locks can't provide mutual exclusion",
            "The order violation — a mutex only guarantees one thread at a time in a region, it says nothing about WHICH thread runs first; a condition variable lets a thread block until a specific condition (like 'settings is ready') becomes true",
            "Both equally — either bug type is fixed the same way",
            "Neither — only process-level synchronization can solve either bug",
          ],
          correctIndex: 1,
          explain: "Atomicity violations are fixed by wrapping the check-and-use (and the conflicting write) in the same lock. Order violations need more than exclusion — they need a thread to be able to wait for a specific event, which is exactly what a condition variable plus a state flag provides.",
        },
      ],
    },
    {
      type: "quiz",
      id: "cp-deadlock-arrangements",
      title: "Could These Lock-Acquisition Arrangements Deadlock?",
      sampleSize: 4,
      questions: [
        {
          q: "Thread X acquires Lock 1 and Lock 2, but in an arbitrary order each time it runs (sometimes 1 then 2, sometimes 2 then 1). Thread Y always acquires Lock 1, then Lock 2 (fixed order). Could this combination deadlock?",
          options: [
            "No — since Thread Y always uses a fixed order, that alone is enough to stay safe",
            "Yes — if Thread X happens to grab Lock 2 first, it can end up holding Lock 2 while waiting for Lock 1 at the same time Thread Y holds Lock 1 and waits for Lock 2 — a classic circular wait",
            "No — deadlock requires at least three distinct locks",
            "Yes, but only when both threads use a fixed order",
          ],
          correctIndex: 1,
          explain: "One thread having a consistent order isn't enough to prevent deadlock if the OTHER thread's order is arbitrary — on some run, Thread X can reverse the usual order and recreate the textbook AB-BA deadlock with Thread Y.",
        },
        {
          q: "Thread X: Lock 1 then Lock 2 (fixed). Thread Y: Lock 1, then Lock 2, then Lock 3 (fixed, same relative order as X on the locks they share). Could this deadlock?",
          options: [
            "Yes — three locks total means a cycle can always form somewhere",
            "No — both threads agree on the relative order of every lock they share (always 1 before 2); Lock 3 is only ever touched by Y, so there's no second thread for it to cycle back to",
            "Yes, but only if Thread Y happens to run first",
            "No — deadlock becomes impossible as soon as more than two locks exist",
          ],
          correctIndex: 1,
          explain: "Deadlock needs a cycle of waiting. Since X and Y never disagree on the order of the locks they both use, and Lock 3 has no second thread contending for it, there's no way to construct a cycle here, no matter how the threads interleave.",
        },
        {
          q: "Thread X: Lock 1 then Lock 2 (fixed). Thread Y: Lock 2 then Lock 3 (fixed). Thread Z: Lock 1 and Lock 2, in an arbitrary order. Could this deadlock?",
          options: [
            "No — X and Y both use fixed, consistent orders, and that's what matters most",
            "Yes — if Thread Z happens to grab Lock 2 before Lock 1, it can hold Lock 2 while waiting for Lock 1 at the same time Thread X holds Lock 1 and waits for Lock 2 — X and Z alone can deadlock, regardless of Thread Y",
            "No — Thread Y breaks any possible cycle by only touching Lock 2 and Lock 3",
            "Yes, but only if all three threads happen to run at the exact same instant",
          ],
          correctIndex: 1,
          explain: "Thread Z's arbitrary order is the problem: X and Z alone can form an AB-BA cycle on Locks 1 and 2, completely independent of whatever Thread Y is doing with Locks 2 and 3. A well-behaved third thread doesn't rescue the other two from each other.",
        },
        {
          q: "Three threads each acquire two locks in a fixed per-thread order that together forms a 3-way cycle (e.g. T1 wants L2 then L3; T2 wants L1 then L2; T3 wants L3 then L1). Under which scheduling condition can deadlock actually occur?",
          options: [
            "Any time at least two of the three threads happen to run concurrently",
            "Only when all three threads are running concurrently — if even one hasn't started yet, or has already finished and released its locks, the cycle is missing a link and can't close",
            "Deadlock occurs no matter how the three threads are scheduled, concurrently or not",
            "Never — a three-way circular wait can't actually cause deadlock, only two-way cycles can",
          ],
          correctIndex: 1,
          explain: "A genuine N-way circular wait needs every thread in the cycle to simultaneously hold its piece while blocked waiting for the next one. Run any two of the three to completion first, in any pairing, and the one lock they share is never mutually held-and-wanted in both directions at once — only running all three concurrently lets the full cycle actually close.",
        },
      ],
    },
  ],
};
