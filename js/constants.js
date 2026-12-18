'use strict';
/* =========================================================================
   CONSTANTS — mudlib vocabulary (weapon/armour types, races, class skills)
   ========================================================================= */
const VALID_WEAPON_TYPES = ["blade", "knife", "projectile", "blunt", "two handed", "polearm", "staff", "whip", "thrown"];
const VALID_ARMOUR_TYPES = ["helmet", "armour", "cloak", "shield", "gloves", "ring", "boots", "amulet", "barding", "necklace", "circlet", "bracelet", "anklet"];
const VALID_MATERIALS = ["cloth", "leather", "mail", "plate"];
const VALID_CLOTHING_TYPES = ["belt", "wed_ring", "tabard", "accessory", "shirt", "dress", "trousers"];
const GENDERS = ["male", "female", "neuter"];

const RACES = ['Arachnid','Artrell','Aurin','Basilisk','Bat','Bee','Beetle','Beholder','Bird','Carrion-crawler','Centaur','Centipede','Chimera','Cockatrice','Crocodile','Crustacean','Dagon','Drider','Drow','Dwarf','Elf','Equine','Equine-winged','Faerie','Fish','Frog','Giant','Gnome','Half-Elf','Halfling','Half-Orc','Human','Humanoid-tail','Insectoid','Insectoid-winged','Lizardman','Merperson','Null','Nymph','Octopus','Otyugh','Quadruped','Quadruped-winged','Ray','Reptile','Reptile-winged','Satyr','Slime','Snakeman','Snake-winged','Turtle','Worm'];
// Typos that existed in older versions of the race list -> corrected value.
const RACE_FIXES = { 'nsectoid-winged': 'Insectoid-winged', 'Snae-winged': 'Snake-winged' };

const ALIGN_MAP = { 1250: "SAINTLY", 1000: "RIGHTEOUS", 750: "GOOD", 500: "BENEVOLENT", 250: "NICE", 0: "NEUTRAL", "-250": "MEAN", "-500": "MALEVOLENT", "-750": "EVIL", "-1000": "NEFARIOUS", "-1250": "DEMONIC" };
const ALIGN_KEYS = Object.keys(ALIGN_MAP).map(Number).sort((a,b) => a - b);

/* --- Directions --- */
const GRID = 60;        // world units between grid cells
const ROOM_SIZE = 35;   // drawn room square size
const STD_DIRS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest", "up", "down"];
const DIR_ALIASES = { n:"north", ne:"northeast", e:"east", se:"southeast", s:"south", sw:"southwest", w:"west", nw:"northwest", u:"up", d:"down", up:"up", down:"down" };
const OPPOSITE = { north:"south", south:"north", east:"west", west:"east", northeast:"southwest", southwest:"northeast", northwest:"southeast", southeast:"northwest", up:"down", down:"up", in:"out", out:"in", enter:"out" };
const DIR_OFFSETS = { north:[0,-1,0], south:[0,1,0], east:[1,0,0], west:[-1,0,0], northeast:[1,-1,0], northwest:[-1,-1,0], southeast:[1,1,0], southwest:[-1,1,0], up:[0,0,1], down:[0,0,-1] };

// Fields copied by "Copy Room" / Shift+dig. Position, id and file name are never copied.
const ROOM_COPY_KEYS = ["name", "longDesc", "terrain", "path", "light", "nightLight", "combatModifier", "height", "noPick", "noPickMsg", "comments", "details", "objects", "monsters", "atmos", "fishing", "stable", "macros", "macroSeq", "lightDay"];
// Fields a freshly dug room inherits from the room it was dug from.
const ROOM_INHERIT_KEYS = ["terrain", "light", "nightLight", "lightDay"];

/* --- Class skill / spell lists --- */
const CLASS_SPELLS = {
    'None': [],
        'Fighter': [
            // --- Combat ---
            'fwrath', 'storm', 'whirl', 'charge', 'harass', 'fan', 'chop', 
            'plunge', 'pommel', 'wind', 'press', 'cleave', 'aim', 'headstrike', 
            'hone', 'rap', 'bump', 'thrust',

            // --- Defence ---
            'sweep', 'position', 'takedown', 'pivot', 'impede', 'regroup', 
            'disarm', 'misderect',

            // --- Ferocity ---
            'frenzy', 'headbutt', 'fury', 'disembowel', 'burst', 'thunder', 
            'channel', 'invigorate', 'scythe', 'gore', 'quickstrike', 'trophy', 
            'butcher',

            // --- Shields ---
            'divert', 'shieldstrike', 'fend', 'clear', 'smash', 'batter', 
            'bash',

            // --- Tank ---
            'rampage', 'tower', 'mutilate', 'infuriate', 'decimate', 'surge', 
            'carve', 'challenge', 'shieldwall', 'whiplash', 'steadfast', 
            'sunder', 'reave', 'taunt',

            // --- Warcry ---
            'terrify', 'warcry', 'fighterpose', 'snarl', 'goad'
        ],
        'Warmage': [
            // Magic Defence
            'innervate', 'shockwall', 'fortify', 'iceblock', 'manashield', 
            'counterspell', 'shroud', 'amagic',

            // Magic Attack
            'plance', 'shockwave', 'inferno', 'glacier', 'static', 
            'meteor', 'antipode', 'pspray', 'blast', 'dbfireball', 
            'abolt', 'midwinter', 'scorch', 'annihilate', 'icelance', 
            'fireball', 'icebolt', 'confuse', 'cage', 'bolt', 
            'burn', 'cone', 'disintegrate', 'fear', 'weaken', 'missile',

            // Conjuring
            'dfocus', 'summon', 'grary', 'drage', 'reflect', 
            'reverse', 'haste', 'slow', 'dismiss', 'mpose', 
            'rary', 'absorb', 'conjure', 'light', 'enchant', 
            'portal', 'teleport', 'fudd', 'lore', 'mirror', 
            'mist', 'chains', 'comprehend', 'scry'
        ],
        'Cleric': [
            // --- Auria (Life, Youth, Nurturing) ---
            'harmony', 'heal', 'resurrect', 'soothe', 'cdisease', 
            'revive', 'refresh', 'remedy', 'cure', 'replace', 
            'purify', 'discern', 'preserve', 'mend',

            // --- Brangwen (Battle, Courage, War) ---
            'imbue', 'fstrike', 'quake', 'enunciate', 'chant', 
            'entreat', 'guidance', 'bless', 'sprinkle',

            // --- Caitlin (Protection, Endurance) ---
            'sentinel', 'aid', 'succor', 'buffer', 'barrier', 
            'silence', 'sanctuary', 'rcurse', 'ward', 'peace', 
            'rparalysis', 'shield',

            // --- Jeroth (Faith, Purity, Justice) ---
            'holy', 'scourge', 'exorcise', 'wrath', 'smite', 
            'sanctify', 'dispel', 'tongues', 'rebuke', 'cgaze', 
            'turn', 'soulsee', 'release'
        ],
        'Rogue': [
            // --- Whip ---
            'flog', 'wscourge', 'wcrack', 'thrash', 'flay', 
            'wsnap', 'lash', 'flick',

            // --- Stealth ---
            'rhide', 'cutpurse', 'eavesdrop', 'slip', 'steal', 
            'place', 'filch', 'ppocket', 'stealth', 'sneak', 'peek',

            // --- Skullduggery ---
            'envenom', 'lace', 'ingest', 'smokebomb', 'acidbomb', 
            'gasbomb', 'stinkbomb', 'disguise', 'snatch', 'slit', 
            'firecracker', 'grab', 'shard', 'serrate', 'defuse', 
            'assess', 'kickme', 'lockpick', 'toolkit',

            // --- Murder ---
            'assassinate', 'hamstring', 'gut', 'bag', 'perforate', 
            'backstab', 'stab', 'gouge', 'trip', 'garotte', 
            'knock', 'lunge', 'shank', 'rgpose', 'twist', 
            'sap', 'shiv',

            // --- Defence ---
            'deflect', 'blindfight', 'dodge', 'vanish', 'flank',

            // --- Bargaining ---
            'acoward', 'braggart', 'cut', 'distract', 'haggle', 
            'appraise', 'strip'
        ],
        'Druid': [
            // --- Woodcraft ---
            'pfury', 'umbra', 'change', 'doom', 'manaspring', 
            'passoak', 'liveoak', 'briars', 'entangle', 'hold', 
            'barkskin', 'tree', 'ffire', 'spirit', 'befriend', 
            'fire', 'detect', 'balance', 'empathy', 'plant', 
            'predict',

            // --- Healing ---
            'wgrowth', 'nurture', 'recovery', 'symbiosis', 'oakshield', 
            'wellspring', 'restore', 'showers', 'regenerate', 'seed', 
            'regrowth', 'rejuvenate', 'serenity', 'rebirth', 'bloom', 
            'reincarnate', 'revitalise', 'swiftness', 'veil', 'breeze', 
            'neutralize', 'nourish', 'goodberry',

            // --- Ferocity ---
            'crush', 'rend', 'eviscerate', 'mangle', 'enrage', 
            'furor', 'claw', 'droar', 'ravage', 'fervor', 
            'lacerate', 'maim', 'roar', 'evade', 'swipe', 
            'uswipe', 'ironhide', 'rip', 'rush', 'vigour', 
            'pounce', 'ram', 'ravening', 'thorns', 'rake', 
            'bite', 'devour', 'growl', 'maul', 'prowl', 
            'fly', 'pilfer',

            // --- Conjuring ---
            'deluge', 'tremor', 'wildfire', 'rockfall', 'death', 
            'windstrike', 'cyclone', 'elemental', 'tornado', 'primal', 
            'starbeam', 'chain', 'heat', 'weather', 'frostbite', 
            'heatwave', 'animate', 'protect', 'lightning', 'sear', 
            'stone', 'wall', 'shillelagh', 'cloud', 'pebble', 
            'torch'
        ],
        'Monk': [
            // --- Chi / Offensive ---
            'qpalm', 'chistorm', 'fow', 'cacophony', 'epalm', 
            'chihaste', 'palm', 

            // --- Chi / Defensive ---
            'premonition', 'reiki', 'hhands', 'presence', 'focus', 
            'subdue', 'chishield', 

            // --- Physical / Offensive ---
            'dkick', 'assault', 'kick', 'punch', 'blind', 
            'stun', 'pummel', 'spin', 

            // --- Physical / Defensive ---
            'counter', 'yado', 'awareness', 'freeaction', 'step', 
            'backflip', 'block', 

            // --- Utility / None ---
            'starch', 'sew', 'stance', 'monkpose'
        ],
        'Ranger': [
            // --- Woodcraft ---
            'rtattoo', 'feed', 'snare', 'disable', 'canimal', 
            'instruct', 'skin', 'track', 'fcall', 'root', 
            'rrod', 'sentry', 'fwhistle', 'make', 'tcheck', 
            'erase', 'lay',

            // --- Projectile ---
            'skewer', 'rstring', 'rapid', 'fix', 'rshot', 
            'bowyer', 'hunt', 'volley', 'sshot', 'forage', 
            'fletch', 'ashot',

            // --- Healing ---
            'salve', 'rpose', 'bandage',

            // --- Blade ---
            'slice', 'ambush', 'feint',

            // --- Stealth ---
            'pursue', 'conceal',

            // --- Constitution ---
            'swind'
        ]
};
