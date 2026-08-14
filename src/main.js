// Entry point. The three existing scripts keep their original files and their
// original order — they are independent of each other and of the hero, so they
// are imported here purely for their side effects, unchanged.
import "../script.js";
import "../skill-map.js";
import "../motion.js";

import { mountHero } from "./hero/index.js";

mountHero();
