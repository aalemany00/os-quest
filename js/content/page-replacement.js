export default {
  id: "page-replacement",
  icon: "🔄",
  title: "Page Replacement",
  description: "How the OS picks which page to evict when physical memory fills up, and why that single decision matters so much.",
  readings: [
    { kind: "chapter", chapter: 21, title: "Beyond Physical Memory: Mechanisms", file: "vm-beyondphys.pdf" },
    { kind: "chapter", chapter: 22, title: "Beyond Physical Memory: Policies", file: "vm-beyondphys-policy.pdf" },
    { kind: "slides", title: "Lecture 12 — Page Replacement (PreClass)", file: "TCSS 422 Lecture 12 Page Replacement - PreClass.pptx" },
  ],
  notes: [
    {
      heading: "Swapping and the page fault",
      body: "Physical memory is backed by a much bigger, much slower disk (the swap space). When the OS needs to free up a frame, it evicts a page from memory, marks that page's PTE invalid, and stores the page's disk location inside the now-unused PTE bits. Later, if the process touches that page again, the invalid PTE causes a trap called a page fault. The OS's page-fault handler reads the PTE to find where the page lives on disk, finds (or frees up) a physical frame, reads the page in, updates the PTE to point at the new frame and mark it present, and finally restarts the faulting instruction — which this time succeeds.",
    },
    {
      heading: "Why page replacement is needed at all",
      body: "None of this matters while memory has free frames — a fault just grabs one. The real problem starts once a process (or the whole system) has used up all the frames it's allowed: now every new page fault forces the OS to pick some OTHER page to kick out first, to free a frame for the one coming in. The algorithm that makes that choice is the page-replacement policy (also called the page-eviction policy), and which page it picks has a huge effect on performance — picking badly can make a program run at disk speed instead of memory speed.",
    },
    {
      heading: "The working-set idea: keep the hot 20% in memory",
      body: "Disk is orders of magnitude slower than memory, so the whole goal of a good replacement policy is to keep average access time close to memory speed, not disk speed. Informally, real programs tend to follow an 80-20 pattern: around 20% of their pages are 'hot' (accessed constantly) and the other 80% are 'cold' (rarely touched). A good policy exploits this by keeping the hot 20% resident in memory and letting the cold 80% sit out on disk — so almost every access hits memory even though the full address space is far bigger than physical memory.",
    },
    {
      heading: "FIFO replacement, worked",
      body: "FIFO is the simplest policy: pages sit in a queue in the order they were brought into memory, and eviction always takes the oldest one, regardless of whether it's still being used. Reference string 1,2,3,4,1,2,5,1,2,3,4,5 (12 accesses): with 3 physical frames, FIFO produces 9 page faults. With 4 frames — MORE memory — FIFO produces 10 page faults. More frames made things WORSE, not better, which is exactly the oddity the next note is about.",
    },
    {
      heading: "Belady's Anomaly",
      body: "The FIFO result above is a real, famous phenomenon: giving a process MORE physical memory does not always reduce its page faults, and can even increase them. This is Belady's Anomaly. It only shows up with certain policies (FIFO is the classic example) on certain reference strings — it isn't universal — but it's a clear warning that 'just add more RAM' isn't guaranteed to help under every replacement scheme.",
    },
    {
      heading: "Optimal (Belady's) replacement — the impossible yardstick",
      body: "The optimal policy always evicts whichever page in memory won't be used again for the longest time in the future. This provably minimizes the number of faults — but it requires knowing the future reference stream in advance, so no real system can implement it. Its entire purpose is as a theoretical best-case benchmark: run it alongside a real policy to see how much room is left on the table. On the same reference string with 4 frames, Optimal produces only 6 page faults — compared to FIFO's 10 with the same 4 frames, that's a big gap. (With 3 frames, Optimal gives 7 faults.)",
    },
    {
      heading: "LRU: using the past to approximate the future",
      body: "Least-Recently-Used evicts whichever page has gone the longest without being accessed, on the theory that recent usage predicts near-future usage (the 'locality' most real programs exhibit). On the same reference string, with 4 frames, LRU produces 8 page faults — sitting neatly between FIFO's 10 and Optimal's 6, i.e. noticeably better than FIFO without needing to see the future. With only 3 frames, though, LRU gives 10 faults — no better than FIFO at all in that case, a reminder that LRU's advantage isn't guaranteed; it depends on the access pattern and how much memory you have to work with.",
    },
    {
      heading: "LRU's own worst case",
      body: "LRU can be exactly wrong on patterns that loop through more distinct pages than there are frames. Example: reference string 1,2,3,4,5,1,2,3,4,5 with only 4 frames. Every single access is a miss, because LRU always evicts the page that's about to be needed again next — the opposite of what you'd want. For this specific looping pattern you'd actually want to evict the MOST recently used page (MRU), not the least. This is the textbook's 'looping-sequential' worst case, and it's why no real system relies on pure, unmodified LRU for every workload.",
    },
    {
      heading: "Why exact LRU isn't actually built, in practice",
      body: "True LRU needs to know, precisely, the full recency ordering of every page on every single access. Doing that exactly costs one of two expensive things: (a) a hardware timestamp written to every PTE on every memory reference, plus scanning the entire page table to find the oldest timestamp when it's time to evict — doubling memory traffic — or (b) maintaining a doubly-linked list that gets reordered on every single access, which is far too costly to do on every memory reference. Both are impractical at real memory sizes, so real operating systems approximate LRU instead of implementing it exactly.",
    },
    {
      heading: "Clock (second-chance) replacement",
      body: "The practical approximation: one hardware-maintained 'accessed' (reference) bit per PTE, set to 1 automatically whenever the page is touched. The OS keeps pages in a circular list with one scanning pointer (the 'clock hand'). To evict, walk the circle like FIFO, but give any page with its accessed bit set to 1 a second chance: clear that bit to 0 and move on, rather than evicting it. The first page found with an accessed bit already at 0 gets evicted. For very large memories, a two-handed variant runs a leading hand that clears accessed bits and a trailing hand (some distance behind) that evicts whatever it finds still at 0 — letting the two hands move in lockstep around the circle instead of one hand doing both jobs.",
    },
    {
      heading: "Other replacement algorithms (brief)",
      body: "Random eviction: trivially simple to implement, and its very randomness means it has no systematic worst case the way FIFO does with Belady's Anomaly — not a great policy, but not pathologically bad either. LFU (Least-Frequently-Used): track an access count per page and evict the one used least often, typically decaying counts over time so old bursts of activity don't permanently protect a page. MFU (Most-Frequently-Used): evict the page with the HIGHEST access count instead — the reasoning being that a page with a very LOW count was probably just brought in and hasn't proven itself yet, so a high count might mean 'already got its use out of the way.' Neither LFU nor MFU sees much real-world use; they're mentioned mainly as contrast to LRU's recency-based approach.",
    },
    {
      heading: "Fixed-space vs. variable-space allocation",
      body: "Separately from WHICH page to evict, the OS also has to decide HOW MUCH memory each process gets. Fixed-space algorithms give every process a set page-frame limit and do local replacement — once a process hits its limit, it only evicts its own pages, never another process's. Simple and predictable, but a process that genuinely needs more memory can suffer while another process with slack frames sits fine. Variable-space algorithms let an individual process's allocation grow and shrink over time via global replacement — any process's pages are fair game for eviction. More flexible and often more efficient overall, but it means one badly-behaved, memory-hungry process can degrade every other process on the system.",
    },
    {
      heading: "Page Fault Frequency (PFF)",
      body: "PFF is a variable-space algorithm that adjusts each process's memory allocation based on its observed page-fault rate. If a process's fault rate climbs above a high threshold, the OS gives it more frames, hoping that extra room reduces faults (though this doesn't always pan out — under Belady's Anomaly with FIFO, more frames could make faults worse instead of better). If a process's fault rate drops below a low threshold, the OS takes frames away from it, since it's clearly running comfortably with room to spare, and reassigns that memory elsewhere.",
    },
  ],
  blocks: [
    {
      type: "flashcards",
      id: "pagerep-flash",
      title: "Page Replacement Vocabulary",
      cards: [
        { front: "Page fault", back: "A trap caused by accessing a page whose PTE is marked invalid/not-present (because it's been swapped out to disk). The OS's page-fault handler reads the page back in from disk and restarts the faulting instruction." },
        { front: "Page replacement algorithm (eviction policy)", back: "The algorithm the OS uses to pick which page to kick out of memory when a process needs a free frame and none is available." },
        { front: "80-20 rule / working set", back: "The informal observation that programs tend to keep ~20% of their memory 'hot' (frequently used) and ~80% 'cold' — so a good policy keeps the hot 20% in memory and lets the cold 80% live on disk." },
        { front: "FIFO replacement", back: "Evict whichever page was fetched into memory longest ago, regardless of whether it's still being used — simple queue-based eviction." },
        { front: "Belady's Anomaly", back: "The surprising result that giving a process MORE physical memory can sometimes cause MORE page faults, not fewer — seen with FIFO on certain reference strings." },
        { front: "Optimal (Belady's) replacement", back: "Evict whichever page won't be used again for the longest time in the future. Minimizes faults, but requires knowing the future, so it's only usable as a theoretical best-case comparison point, never as a real policy." },
        { front: "LRU (Least-Recently-Used)", back: "Evict whichever page hasn't been accessed for the longest time so far, using the recent past to approximate the (unknowable) future." },
        { front: "LRU's worst case", back: "Looping over more distinct pages than there are frames (e.g. 1,2,3,4,5,1,2,3,4,5 with 4 frames) — LRU evicts exactly the page about to be reused next, the opposite of helpful; you'd want MRU eviction instead on this pattern." },
        { front: "Why exact LRU isn't built in practice", back: "True LRU needs either a hardware timestamp per PTE plus a full table scan on every eviction, or a doubly-linked list reordered on every single memory access — both too expensive at real memory sizes." },
        { front: "Clock algorithm (second-chance replacement)", back: "Approximates LRU cheaply using one hardware 'accessed' bit per page. Walk pages like FIFO, but give any page with accessed=1 a second chance (clear the bit, move on); evict the first page found with accessed=0." },
        { front: "Accessed (reference) bit", back: "A single hardware-maintained bit per PTE, set to 1 whenever that page is touched. The OS clears it manually; the clock algorithm relies on this bit to approximate recency of use without per-access bookkeeping." },
        { front: "Two-handed clock", back: "An enhancement for large memories: a leading hand clears accessed bits as it moves around the circular list, and a trailing hand (following at a distance) evicts whichever pages it finds still at 0." },
        { front: "LFU vs. MFU", back: "LFU evicts the least-frequently-used page (tracked access counts, often decayed over time); MFU evicts the most-frequently-used page, on the theory that a low-count page was just brought in and hasn't been used yet. Neither is common in practice." },
        { front: "Fixed-space allocation (local replacement)", back: "Each process gets a fixed page-frame limit and only evicts its OWN pages when it hits that limit — simple, but inflexible if one process genuinely needs more memory." },
        { front: "Variable-space allocation (global replacement)", back: "A process's allocation can grow or shrink over time, and any process's pages are eligible for eviction — more flexible, but one misbehaving process can hurt everyone else." },
        { front: "Page Fault Frequency (PFF)", back: "A variable-space algorithm: give a process more memory if its fault rate rises above a high threshold, take memory away if its fault rate falls below a low threshold." },
      ],
    },
    {
      type: "quiz",
      id: "pagerep-faultcount-quiz",
      title: "FIFO vs. Optimal vs. LRU (verified fault counts)",
      sampleSize: 6,
      questions: [
        {
          q: "Reference string 1,2,3,4,1,2,5,1,2,3,4,5. With 4 physical frames, how many page faults does FIFO produce, and why is that notable?",
          options: [
            "6 faults — FIFO matches Optimal exactly with 4 frames",
            "10 faults — MORE than the 9 faults FIFO produces with only 3 frames, demonstrating Belady's Anomaly",
            "8 faults — the same as LRU with 4 frames",
            "4 faults — one per distinct page value that appears twice",
          ],
          correctIndex: 1,
          explain: "FIFO produces 9 faults with 3 frames but 10 faults with 4 frames on this exact reference string — more memory made things WORSE, which is precisely Belady's Anomaly.",
        },
        {
          q: "Same reference string, 4 frames. How many faults does the (unimplementable) Optimal policy produce?",
          options: ["10", "8", "6", "9"],
          correctIndex: 2,
          explain: "Optimal evicts whichever page won't be needed again for the longest time, producing only 6 faults with 4 frames -- the theoretical best case FIFO (10) and LRU (8) are both compared against.",
        },
        {
          q: "Same reference string, 4 frames. How many faults does LRU produce?",
          options: ["6", "8", "10", "12"],
          correctIndex: 1,
          explain: "LRU produces 8 faults with 4 frames -- worse than Optimal's 6, but clearly better than FIFO's 10, since it uses recent-access history instead of just arrival order.",
        },
        {
          q: "Same reference string, but now with only 3 frames. How many faults does LRU produce, and what does that reveal?",
          options: [
            "7 faults -- LRU always beats FIFO",
            "9 faults -- one fewer than FIFO",
            "10 faults -- the same as FIFO, showing LRU doesn't always outperform FIFO, especially with fewer frames",
            "3 faults -- LRU is nearly perfect here",
          ],
          correctIndex: 2,
          explain: "With only 3 frames, LRU also produces 10 faults -- identical to FIFO. LRU's edge over FIFO isn't guaranteed; it depends on the reference pattern and how much memory is available.",
        },
        {
          q: "Reference string 1,2,3,4,5,1,2,3,4,5 with 4 frames (fewer frames than distinct pages). How does LRU perform, and why?",
          options: [
            "It performs perfectly, since LRU always predicts the future correctly",
            "Every single access is a miss, because LRU keeps evicting exactly the page that's about to be reused next",
            "It performs the same as Optimal on this pattern",
            "It performs better than on the earlier reference string, since there are fewer distinct pages",
          ],
          correctIndex: 1,
          explain: "This looping pattern is LRU's worst case: with fewer frames than distinct pages in the loop, LRU evicts the least-recently-used page, which is always the very next one needed -- the opposite of what you'd want. MRU eviction would actually do better here.",
        },
        {
          q: "Why is the Optimal (Belady's) replacement policy never actually used as a real system's page-replacement policy?",
          options: [
            "It is too simple and performs worse than FIFO in practice",
            "It requires knowing the future reference stream in advance, which is impossible for a general-purpose OS",
            "It requires more hardware support than any real CPU provides",
            "It only works correctly with exactly 4 physical frames",
          ],
          correctIndex: 1,
          explain: "Optimal evicts whichever page won't be used for the longest time in the future -- which requires knowing what the program will do before it does it. It's used only as a yardstick to measure how close a real, implementable policy gets to the best possible result.",
        },
      ],
    },
    {
      type: "ordering",
      id: "pagerep-fifo-trace-order",
      title: "Trace FIFO's Evictions (3 Frames)",
      prompt: "Reference string 1,2,3,4,1,2,5,1,2,3,4,5 with 3 physical frames. The first three accesses (1,2,3) are compulsory misses that just fill the empty frames. Put the SIX pages FIFO evicts afterward in the order it evicts them.",
      steps: [
        "Evict page 1 (to bring in page 4)",
        "Evict page 2 (to bring in page 1)",
        "Evict page 3 (to bring in page 2)",
        "Evict page 4 (to bring in page 5)",
        "Evict page 1 (to bring in page 3)",
        "Evict page 2 (to bring in page 4)",
      ],
    },
    {
      type: "matching",
      id: "pagerep-algo-match",
      title: "Match the Replacement Algorithm to Its Strategy",
      pairs: [
        { term: "FIFO", def: "Evict the page that has been in memory the longest, regardless of recent use." },
        { term: "Optimal (Belady's)", def: "Evict the page that won't be used again for the longest time -- requires knowing the future, so only usable as a benchmark." },
        { term: "LRU", def: "Evict the page that hasn't been accessed for the longest time so far, using the past to predict the future." },
        { term: "Clock (second-chance)", def: "Walk pages like FIFO, but skip (clear the accessed bit of) any page recently touched; evict the first one found with accessed=0." },
        { term: "Random", def: "Pick a page to evict at random -- avoids systematic worst cases like Belady's Anomaly, simple to implement." },
        { term: "LFU", def: "Evict the page with the lowest access count, decayed over time so old usage doesn't stick around forever." },
        { term: "MFU", def: "Evict the page with the highest access count, on the reasoning that a low-count page was probably just brought in." },
        { term: "Page Fault Frequency (PFF)", def: "Give a process more frames if its fault rate rises above a high threshold; take frames away if it falls below a low threshold." },
      ],
    },
  ],
};
