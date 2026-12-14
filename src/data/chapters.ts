export interface PresenterQA {
  question: string;
  answer: string;
}

export interface ChapterMeta {
  id: number;
  hash: string;
  shortTitle: string;
  title: string;
  subtitle: string;
  tag: string;
  notes: {
    analogyTitle: string;
    analogyText: string;
    demoCues: string[];
    qa: PresenterQA[];
  };
}

export const CHAPTERS: ChapterMeta[] = [
  {
    id: 1,
    hash: '#scene-1',
    shortTitle: 'Meet CouchDB',
    title: 'Meet Apache CouchDB',
    subtitle: 'The database that speaks the Web: native HTTP + JSON, offline-first multi-master sync, and crash-proof storage.',
    tag: 'Overview',
    notes: {
      analogyTitle: 'Think of CouchDB like "Git + Google Docs Offline" for JSON data',
      analogyText:
        'Most traditional databases are like a single library desk where everyone must stand in line while one librarian edits the master ledger. Apache CouchDB is like giving every laptop, phone, and server its own mini-library that speaks plain HTTP. People can read and edit offline on an airplane, and when they reconnect, their copies automatically sync over ordinary web requests.',
      demoCues: [
        'Point to the animated SVG diagram: highlight that Web, Mobile (PouchDB), and IoT Edge clients all send plain HTTP PUT/GET requests — no proprietary binary driver needed.',
        'Click "Fire HTTP PUT" and trace the JSON document entering the cluster.',
        'Click "Toggle Mobile Offline" so the phone disconnects, click "Write on Offline Phone", then reconnect and watch the sync pulse heal both sides.',
        'Walk briefly through the 4 Superpowers cards and mention Medic Mobile (rural offline healthcare) and IBM Cloudant as memorable real-world proof.',
      ],
      qa: [
        {
          question: 'Wait — does CouchDB really have no custom binary wire protocol?',
          answer:
            'Correct! You can literally query and write to CouchDB using `curl` or your web browser. Every database, document, attachment, and replication endpoint is a RESTful HTTP URL returning JSON.',
        },
        {
          question: 'What is PouchDB in the diagram?',
          answer:
            'PouchDB is an open-source JavaScript database that runs inside web browsers and mobile apps and speaks CouchDB’s exact HTTP replication protocol, enabling true offline-first apps.',
        },
        {
          question: 'Why does the logo have a couch? What does COUCH stand for?',
          answer:
            'COUCH stands for "Cluster Of Unreliable Commodity Hardware" — reflecting its design goal of surviving flaky networks, cheap servers, and sudden power outages with zero drama ("Relax").',
        },
      ],
    },
  },
  {
    id: 2,
    hash: '#scene-2',
    shortTitle: 'DB Face-Off',
    title: 'CouchDB vs. Other Databases',
    subtitle: 'Live side-by-side race against PostgreSQL, MongoDB, and Cassandra under normal loads, partitions, and crashes.',
    tag: 'Architecture',
    notes: {
      analogyTitle: 'Four Different Tools in a Workshop — Not One "Best" Database',
      analogyText:
        'PostgreSQL is a precision Swiss bank vault (strict rules, single leader). MongoDB is a flexible filing cabinet with a head manager (primary node). Cassandra is a giant multi-lane highway built for write firehoses. CouchDB is a fleet of self-sufficient field notebooks that work anywhere — even off the grid — and sync cleanly over HTTP.',
      demoCues: [
        'Start on "Normal Write" and click "Run Live Race" so students see all 4 databases succeed.',
        'Switch to "Network Partition / Offline Client" and run the race: point out how PostgreSQL and MongoDB replicas reject writes without reaching the Primary, while CouchDB accepts local writes immediately!',
        'Switch to "Primary Node Crash" to contrast failover election pauses against CouchDB’s masterless peer routing.',
        'Click each database pill on the CAP Triangle SVG to explain why CouchDB chooses Availability + Partition Tolerance (AP) with eventual consistency.',
      ],
      qa: [
        {
          question: 'If CouchDB is AP, does that mean it is "less reliable" than PostgreSQL?',
          answer:
            'No — they optimize for different failure modes. PostgreSQL guarantees strict cross-row ACID transactions (CP under partition) at the cost of refusing writes when disconnected from the primary. CouchDB guarantees every reachable node stays writable (AP) and preserves conflicts explicitly instead of silently dropping data.',
        },
        {
          question: 'How is CouchDB different from MongoDB if both store JSON documents?',
          answer:
            'Three big differences: (1) MongoDB uses a primary-secondary model with binary BSON drivers, whereas CouchDB is masterless multi-master over plain HTTP/JSON; (2) CouchDB natively syncs directly to browsers/phones via PouchDB; (3) CouchDB uses an append-only B-Tree + MVCC revision trees instead of in-place WiredTiger updates.',
        },
      ],
    },
  },
  {
    id: 3,
    hash: '#scene-3',
    shortTitle: 'JSON & MVCC',
    title: 'JSON Docs, REST API & MVCC (_id & _rev)',
    subtitle: 'How CouchDB serves thousands of concurrent readers and writers with zero write locks using optimistic revision tokens.',
    tag: 'Data Model',
    notes: {
      analogyTitle: 'Like Checking Out Version Stamps on a Wiki Page Instead of Locking the Room',
      analogyText:
        'Imagine Alice and Bob both open a Wikipedia page (Version 1). A locking database would bar Bob from even opening the editor while Alice types. CouchDB lets both read freely without locks. When Alice saves, the page becomes Version 2. When Bob tries to save his edit stamped "Version 1", CouchDB politely says "409 Conflict — someone saved Version 2 while you were typing; fetch Version 2 and retry."',
      demoCues: [
        'Point to the document JSON on screen: highlight `_id` (the unique URL path) and `_rev` (`<generation>-<hash>`).',
        'Click "1. Simulate Alice & Bob Race" — watch both read `1-xxx`, Alice’s PUT return `201 Created` (`2-yyy`), and Bob’s stale PUT bounce back with a red `409 Conflict`!',
        'Click "2. Bob Refetches Latest & Retries" to show how clients cleanly resolve optimistic concurrency into `3-zzz`.',
        'Try typing a custom `_id` and JSON payload in the composer, then click "DELETE (Tombstone)" to show that CouchDB marks deletions with `_deleted: true` rather than erasing history.',
      ],
      qa: [
        {
          question: 'Why does CouchDB use tombstones (`_deleted: true`) instead of immediately removing deleted docs?',
          answer:
            'Because of offline replication! If a phone was offline when you deleted a doc, simply erasing it from the server would cause the phone to re-upload the deleted doc next time it syncs. A tombstone tells peers: "this document was intentionally deleted."',
        },
        {
          question: 'Can I use `_rev` as a permanent version-control history for my app?',
          answer:
            'No! `_rev` exists for MVCC concurrency control and replication. When compaction runs, old document bodies are reclaimed (though revision ID stems remain for sync). If you need user-facing audit history, store immutable event documents.',
        },
      ],
    },
  },
  {
    id: 4,
    hash: '#scene-4',
    shortTitle: 'B-Tree Storage',
    title: 'Append-Only B-Tree Storage & Compaction',
    subtitle: 'Inside a `.couch` file: Copy-on-Write appends, instant power-loss recovery, and background compaction.',
    tag: 'Storage Engine',
    notes: {
      analogyTitle: 'An Accountant’s Ledger Written in Permanent Ink (No Eraser Allowed!)',
      analogyText:
        'If an accountant erases numbers in a notebook and the lights go out halfway through, the page is ruined. Instead, CouchDB NEVER erases or overwrites old disk blocks — every update writes a brand-new line at the bottom of the file, plus a signed checksummed Footer Header. If power fails mid-write, CouchDB simply looks up one line to the last signed footer. Periodically, Compaction copies only the current active balances into a fresh slim notebook.',
      demoCues: [
        'Click "Write / Update Doc" 3 times and watch new Leaf + Copy-on-Write Branch + Root + Header blocks append strictly to the right edge of the `.couch` file while old blocks turn dim amber.',
        'Click "Trace Read Path" to animate a lock-free `GET` walking from the latest Footer Header → Root → Branch → Leaf.',
        'Click "Simulate Mid-Write Power Crash!" — point out the jagged red corrupted block at EOF, and emphasize that CouchDB scans backward 1 block to the last valid Header with ZERO fsck and ZERO data loss.',
        'Click "Run Compaction" to sweep away all dim amber historical & corrupt blocks and watch the Fragmentation meter drop to 0%.',
      ],
      qa: [
        {
          question: 'Doesn’t appending every update waste huge amounts of disk space?',
          answer:
            'Temporarily, yes — that is the intentional trade-off for lock-free reads and crash safety. In production, CouchDB’s automatic compaction daemon runs continuously in the background to reclaim stale blocks and keep disk usage tight.',
        },
        {
          question: 'Why does CouchDB NOT need a Write-Ahead Log (WAL) like PostgreSQL?',
          answer:
            'Because the append-only `.couch` data file itself IS a durable log! Nothing existing is ever mutated in place, so the file on disk is always consistent up to the most recent checksummed Footer Header.',
        },
      ],
    },
  },
  {
    id: 5,
    hash: '#scene-5',
    shortTitle: 'Shards & Quorum',
    title: 'Sharding (Q), Replication (N) & Quorum (R/W)',
    subtitle: 'Dynamo-style clustering: consistent CRC32 hash ring, masterless coordinators, and tunable quorum math.',
    tag: 'Distributed Cluster',
    notes: {
      analogyTitle: 'Library Shelves Divided by A–Z Ranges with Photocopies in Different Buildings',
      analogyText:
        'Suppose a university library grows too big for one room. We split books into Q=4 shelf ranges (A–F, G–L, M–R, S–Z) and store N=3 photocopies of every shelf in different buildings. Any librarian (coordinator) can hash a book title to immediately know which 3 buildings hold it. If W=2 buildings confirm a new book and R=2 buildings answer a lookup, at least one building overlaps (R + W > N)!',
      demoCues: [
        'Type a custom key (e.g. a student’s name like `student:alex`) and click "PUT Document" — watch CRC32 place it on the ring and highlight the owning shard and its N replica nodes.',
        'Point to the `R + W > N` Strong Quorum badge. Adjust W or R sliders to show when read/write sets overlap vs. when stale reads become possible.',
        'Click a live node directly on the SVG to KILL it! Fire another PUT: with 2/3 alive (W=2), CouchDB still returns `201 Created`.',
        'Kill a second replica node of that shard and fire PUT again: point out HTTP `202 Accepted` — CouchDB favors Availability (AP) and queues catch-up for downed nodes!',
        'Click a dead node to REVIVE it and watch internal shard replication catch up automatically.',
      ],
      qa: [
        {
          question: 'Who is the "master" node in a CouchDB 3.x cluster?',
          answer:
            'There is NO master node! Every CouchDB node is an equal peer. Whichever node receives your HTTP request acts as the temporary stateless coordinator, fans out RPCs to the shard’s N replica holders, and merges the responses.',
        },
        {
          question: 'What is the difference between HTTP 201 Created and HTTP 202 Accepted on a write?',
          answer:
            '201 Created means at least W replicas durably confirmed the write (full write quorum met). 202 Accepted means fewer than W replicas were reachable, yet at least 1 replica accepted the write and will asynchronously heal the rest when they return.',
        },
      ],
    },
  },
  {
    id: 6,
    hash: '#scene-6',
    shortTitle: 'Offline Sync',
    title: 'Multi-Master Sync & Conflict Resolution',
    subtitle: 'CouchDB’s signature superpower: bidirectional offline-first replication and deterministic revision trees.',
    tag: 'Replication',
    notes: {
      analogyTitle: 'Two Field Doctors Editing the Same Patient Chart Without Wi-Fi',
      analogyText:
        'Imagine a rural medic on a tablet (Airplane Mode) and a hospital doctor in the cloud both update Maya’s prescription from 50mg — one writes 75mg, the other 60mg. When the tablet returns to cell service, CouchDB doesn’t crash or overwrite someone’s work silently. It runs a 4-step HTTP checklist, keeps BOTH versions as branches on a tree, picks the exact same deterministic winner on every device, and flags the conflict so a human or app can merge safely.',
      demoCues: [
        'Click "Toggle Airplane Mode" on the Field Medic Tablet so the network link turns dashed red.',
        'Click "Edit on Tablet (Offline)" (sets dosage to 75mg) AND "Edit on Cloud HQ" (sets dosage to 60mg) — point out that BOTH succeeded immediately with zero errors!',
        'Reconnect the Tablet ("Go Online") and click "Run 4-Step Sync Protocol" — step through GET `/_changes`, POST `/_revs_diff`, POST `/_bulk_docs`, and PUT `/_local/checkpoint`.',
        'Point to the Revision Tree SVG below: emphasize that BOTH peers picked the exact same winning leaf independently with zero central lock!',
        'Click "Resolve Conflict (Merge 68mg)" to write a clean `3-xxx` merged revision and tombstone the losing branch.',
      ],
      qa: [
        {
          question: 'How do two disconnected servers guarantee they pick the SAME winning revision without talking to a leader?',
          answer:
            'CouchDB’s winner algorithm is 100% deterministic: (1) non-deleted leaves beat deleted leaves; (2) the longest revision chain (highest generation number) wins; (3) exact ties are broken lexicographically by the `_rev` hash string. Every replica computes the exact same answer.',
        },
        {
          question: 'What happens if the internet drops halfway through a huge replication?',
          answer:
            'Because CouchDB periodically writes `_local/<id>` checkpoint documents recording the last synced sequence number, restarting replication picks up right where it left off instead of re-sending everything from zero.',
        },
      ],
    },
  },
  {
    id: 7,
    hash: '#scene-7',
    shortTitle: 'Views & Mango',
    title: 'Incremental MapReduce Views & Mango Queries',
    subtitle: 'Querying JSON without full scans: `lastSeq` incremental MapReduce B-Trees and declarative `_find` queries.',
    tag: 'Querying',
    notes: {
      analogyTitle: 'Updating Only the New Pages in a Book’s Back-of-Book Index',
      analogyText:
        'If a 500-page textbook adds 1 new page at the end, you would never re-read all 500 pages to rebuild the index — you’d only read Page 501 and slot its keywords into the sorted index! CouchDB Views work the exact same way: every View stores its own sorted B-Tree and remembers the last sequence number it saw (`lastSeq`). On query, it only maps newly changed documents.',
      demoCues: [
        'Click "Run Incremental View Query" once so all 6 initial products are indexed into the sorted B-Tree.',
        'Now click "+ Add 1 New Product" (seq 7) and click "Run Incremental View Query" again — point to the green badges showing **1 Mapped, 6 Cached (Skipped)**!',
        'Toggle `group=true` vs. `group=false` and switch reducer between `_sum` and `_count`, then test `startkey`/`endkey` slicing to filter just `coffee` or `tea`.',
        'Switch to the "Mango `_find` Query" tab to show beginners how CouchDB also supports clean MongoDB-style JSON selectors without writing JavaScript.',
      ],
      qa: [
        {
          question: 'Why are MapReduce views updated on read (lazily) instead of synchronously on every write?',
          answer:
            'To keep document writes blazingly fast and append-only! However, CouchDB also supports `?stale=update_after` or background index warmers so production queries never pay a long wait.',
        },
        {
          question: 'Why should we use built-in `_sum`, `_count`, and `_stats` instead of custom JS reduce functions?',
          answer:
            'Built-in reducers run natively inside CouchDB’s Erlang engine (much faster than spawning a JS engine) and are guaranteed to be associative and commutative across B-Tree internal nodes.',
        },
      ],
    },
  },
  {
    id: 8,
    hash: '#scene-8',
    shortTitle: 'Scale & Trade-offs',
    title: 'Global Scale & When (Not) to Use CouchDB',
    subtitle: 'Multi-region edge-to-cloud architectures and an honest engineering decision matrix for choosing CouchDB.',
    tag: 'Production',
    notes: {
      analogyTitle: 'Every Great Architect Knows When to Walk Away from Their Favorite Tool',
      analogyText:
        'Professors love seeing balanced engineering judgment. CouchDB shines like nothing else when data must live across unreliable networks, mobile devices, ships, clinics, or multi-region clusters. On the flip side, if you need strict multi-table bank ledger ACID transactions or complex ad-hoc 8-table SQL joins, reach for PostgreSQL instead!',
      demoCues: [
        'Click "Trigger Global Write Wave" to watch writes propagate asynchronously across US-East, EU-West, AP-South, and offline Edge devices.',
        'Click "Cut EU-West Region" — show how local edge devices keep working without noticing the outage, and traffic shifts cleanly until EU recovers.',
        'Click through 3–4 scenarios in the interactive Decision Matrix (especially "Rural Offline Health App" = Great Fit vs. "High-Frequency Stock Exchange Ledger" = Wrong Tool) to demonstrate real engineering maturity.',
      ],
      qa: [
        {
          question: 'Can CouchDB handle multi-document ACID transactions?',
          answer:
            'No — CouchDB provides ACID guarantees at the single-document level only. If your workload requires atomic transfers across two separate documents (like debiting Account A and crediting Account B simultaneously), use PostgreSQL or CockroachDB.',
        },
        {
          question: 'How big can CouchDB scale in production?',
          answer:
            'IBM Cloudant (built on Apache CouchDB) runs multi-terabyte clusters spanning hundreds of nodes across global datacenters, plus millions of edge/PouchDB clients syncing incrementally over standard HTTPS.',
        },
      ],
    },
  },
  {
    id: 9,
    hash: '#scene-9',
    shortTitle: 'Live Sandbox',
    title: 'Unified Live Sandbox (Q&A Finale)',
    subtitle: 'All engines wired together — interactive cluster + offline edge + storage compaction + live event log + Professor Q&A presets.',
    tag: 'Q&A Finale',
    notes: {
      analogyTitle: 'Your Live Control Deck for Handling Any Professor Question on the Spot',
      analogyText:
        'Instead of answering Q&A questions with hand-waving, click one of the 5 Professor Q&A preset buttons or trigger live writes, node crashes, offline partitions, and compactions right in front of the class while narrating the color-coded event log.',
      demoCues: [
        'Invite the professor or a student to suggest any custom document key, type it in, and click "PUT Document" to show shard hashing, quorum ACKs, and append-only storage all updating together.',
        'If someone asks about offline conflicts, click Preset #1 ("Offline Conflict") and walk through the SYNC + CONFLICT log entries.',
        'If someone asks about disk bloat, click Preset #3 ("Disk Bloat → Compact") and watch the fragmentation meter drop back to 0%.',
        'Use the Event Log category filter chips (SHARD, STORAGE, SYNC, CONFLICT, FAULT, VIEW) to zoom in on whichever subsystem the question targets.',
      ],
      qa: [
        {
          question: 'Is this demo running a real CouchDB backend?',
          answer:
            'No — every algorithm (CRC32 shard ring, MVCC revision trees, append-only B-Tree compaction, 4-step replication handshake, and incremental MapReduce) is implemented in pure deterministic TypeScript unit-tested with Vitest, so the classroom demo can never crash due to Wi-Fi or server hiccups!',
        },
        {
          question: 'What is the #1 takeaway students should remember about Apache CouchDB?',
          answer:
            'CouchDB treats network partitions and offline devices as first-class citizens — combining native HTTP/JSON, crash-proof append-only storage, and deterministic multi-master sync.',
        },
      ],
    },
  },
];
