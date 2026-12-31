"""The presets of every Soundscape: four ways to hear each recording, besides Natural.

Each preset is (title, note, recipe). js/sound-fx.js explains the recipe and plays it.
scripts/add_soundscapes.py writes them to music.json; scripts/level_presets.js then measures each
one in a browser and sets its `trim`, so that every preset is as loud as the recording itself.
"""


def fx(*eq, **more):
    return {**more, **({"eq": [list(e) for e in eq]} if eq else {})}


def L(hz, db): return ("lowshelf", hz, db)
def H(hz, db): return ("highshelf", hz, db)
def P(hz, db, q=0.8): return ("peaking", hz, db, q)


PRESETS = {
    # ── Rain ──
    "color-pink-rain": [
        ("Under the canopy", "Dry beneath thick leaves, rain above", fx(L(250, 3), H(3500, -8), room="wood", wet=0.3)),
        ("Tea house", "Heard through a paper screen", fx(P(500, 3), lp=1700, room="room", wet=0.25)),
        ("Bright leaves", "Every drop a little clearer", fx(P(4200, 5, 0.7), hp=260, width=1.3)),
        ("Drowsy drizzle", "Soft and low, drifting in and out", fx(L(300, 4), lp=1100, sway=[5, 17])),
    ],
    "scape-attic-window": [
        ("Under the duvet", "Deep, warm and very far away", fx(L(200, 4), lp=520, width=0.6)),
        ("Window ajar", "Cool air and crisp drops", fx(P(3800, 5), hp=180, width=1.2)),
        ("Down the stairs", "Rain from the floor above", fx(P(280, 4), lp=900, room="wood", wet=0.45)),
        ("Reading nook", "Close and soft, with the edge taken off", fx(P(700, 2), H(2600, -9), room="nook", wet=0.3)),
    ],
    "scape-umbrella-walk": [
        ("Hood up", "Muffled and close to your ears", fx(P(450, 4), lp=1300, width=0.5)),
        ("Hard pavement", "Lighter splashes around your feet", fx(P(2600, 4), hp=350, width=1.4)),
        ("Under the bridge", "Drops echoing off old stone", fx(H(3000, -5), room="hall", wet=0.5)),
        ("Slow stroll", "Gentle swells as you walk", fx(L(260, 3), H(3000, -7), sway=[5, 11])),
    ],
    "scape-steady-rain": [
        ("Behind the glass", "A closed window between you and the rain", fx(P(350, 3), lp=1000, room="nook", wet=0.2)),
        ("Covered terrace", "Under a roof, with a little echo", fx(H(4000, -6), room="wood", wet=0.4)),
        ("Voice blanket", "Fuller where people talk, to cover chatter", fx(P(900, 5, 0.5), P(2200, 3, 0.6), H(6000, -5))),
        ("Next room", "Low and even, for long reading", fx(L(220, 4), lp=600, width=0.7)),
    ],
    "scape-tent-rain": [
        ("Deep in the sleeping bag", "Only the low patter gets through", fx(L(250, 5), lp=650, width=0.6)),
        ("Tight canvas", "Crisp taps right above you", fx(P(2400, 5), hp=300)),
        ("Big canvas hall", "The same rain on a much larger tent", fx(P(400, 2), H(3500, -6), room="hall", wet=0.4)),
        ("Passing showers", "Comes and goes with the wind", fx(H(4000, -6), sway=[7, 19])),
    ],
    "scape-rainy-drive": [
        ("Back seat nap", "Low rumble, all the detail gone", fx(L(120, 3), lp=420, width=0.6)),
        ("Parked up", "Less road, more rain on the roof", fx(P(1800, 6), H(4000, 4), hp=280)),
        ("Heater on", "Warm, round and close", fx(P(300, 4), lp=1500, room="nook", wet=0.25)),
        ("Long motorway", "Slow waves of road and rain", fx(H(2500, -6), sway=[4, 23], width=1.2)),
    ],
    "scape-porch-downpour": [
        ("Screen door", "The downpour from just inside", fx(P(500, 3), lp=1500, room="room", wet=0.25)),
        ("Behind thick walls", "A soft, steady roar", fx(L(200, 5), lp=480)),
        ("Chatter cover", "Strong where voices sit", fx(P(1100, 5, 0.5), H(5000, -7))),
        ("Barn door", "Wooden echo, treble tamed", fx(H(3000, -8), room="wood", wet=0.5)),
    ],
    # ── Storms & snow ──
    "scape-distant-thunder": [
        ("Beyond the hills", "Rain faint, thunder soft and wide", fx(L(150, 4), lp=750, width=1.3)),
        ("Safe in the cellar", "Stone walls and a deep, dim rumble", fx(L(140, 5), lp=380, room="cave", wet=0.4)),
        ("Rain in front", "Thunder eased, drops kept", fx(L(180, -9), P(2500, 3), hp=120)),
        ("Old farmhouse", "Creaky wooden warmth", fx(P(320, 3), H(2800, -8), room="wood", wet=0.4)),
    ],
    "scape-summer-storm": [
        ("Shutters closed", "The storm kept well outside", fx(P(260, 3), lp=700, room="room", wet=0.2)),
        ("Hotel balcony", "Open, wide and airy", fx(L(150, -5), P(3000, 3), width=1.5)),
        ("Under a tin roof", "Metallic patter with a ring to it", fx(P(1500, 6, 1.4), P(3100, 4, 1.6), hp=350, room="nook", wet=0.35)),
        ("Rolling in", "Builds and fades like a passing front", fx(H(4000, -5), sway=[8, 27])),
    ],
    "scape-snowstorm": [
        ("Igloo", "Packed snow all around you", fx(L(180, 3), lp=420, room="nook", wet=0.4)),
        ("Keyhole", "A thin whistle through old doors", fx(P(1100, 7, 1.6), hp=500, lp=3000)),
        ("Mountain hut", "Timber walls against the gale", fx(P(300, 3), lp=1300, room="wood", wet=0.35)),
        ("Drifting snow", "Long, slow gusts", fx(H(2000, -7), sway=[8, 21], width=1.3)),
    ],
    "scape-winter-window": [
        ("By the radiator", "Warm inside, winter outside", fx(P(240, 4), lp=850, room="nook", wet=0.25)),
        ("Fresh powder", "Lighter, with the rumble removed", fx(P(2500, 5), hp=350, width=1.2)),
        ("Snowed in", "Hushed and heavy", fx(L(160, 4), lp=330, width=0.7)),
        ("Empty chapel", "Cold air in a tall room", fx(H(2500, -5), hp=120, room="hall", wet=0.5)),
    ],
    # ── Ocean ──
    "scape-ocean-tide": [
        ("Over the dunes", "The sea from behind the sand", fx(L(180, 3), lp=800, width=1.2)),
        ("Barefoot at the edge", "Foam and fizz at your toes", fx(P(4500, 6), hp=250)),
        ("Seashell", "The hollow sea inside a shell", fx(P(620, 9, 2.2), hp=250, lp=1800, room="nook", wet=0.4)),
        ("Beach hut", "Waves through wooden slats", fx(P(400, 3), H(2500, -8), room="wood", wet=0.35)),
    ],
    "scape-night-shore": [
        ("Balcony doors shut", "A sleepy hush behind glass", fx(P(300, 3), lp=750, room="nook", wet=0.2)),
        ("Moonlit walk", "Clearer waves, wide open", fx(P(2800, 4), hp=150, width=1.5)),
        ("Lighthouse stairs", "Surf rising through a stone tower", fx(H(2200, -6), room="cave", wet=0.45)),
        ("Slow breathing", "Rises and falls to unwind to", fx(L(200, 3), H(2500, -8), sway=[7, 12])),
    ],
    "scape-pebble-cove": [
        ("Sea cave", "Pebbles rolling in the dark", fx(H(2500, -6), room="cave", wet=0.5)),
        ("Clifftop", "The same cove from far above", fx(P(400, 2), lp=950, width=1.4)),
        ("Rattling stones", "All about the pebbles", fx(P(3000, 6), hp=600)),
        ("Harbor wall", "Lower, rounder, less splash", fx(L(250, 4), H(1800, -9))),
    ],
    "scape-gull-bay": [
        ("Gulls far off", "Waves first, birds in the distance", fx(P(2600, -8, 0.6), L(250, 3), room="room", wet=0.2)),
        ("Fishing shack", "Salt air through thin walls", fx(P(450, 3), lp=1600, room="wood", wet=0.3)),
        ("Bright morning", "Crisp and wide awake", fx(P(3600, 4), hp=220, width=1.4)),
        ("Deck chair doze", "Soft surf with your eyes shut", fx(L(220, 4), lp=700, sway=[4, 14])),
    ],
    "scape-quiet-harbor": [
        ("Cabin hatch closed", "Dull knocks and low water", fx(L(150, 2), lp=600, room="nook", wet=0.3)),
        ("Fog bank", "Distant and blurred", fx(H(1800, -7), hp=110, room="hall", wet=0.5)),
        ("Clear water", "Lapping up close, engines away", fx(P(2000, 5), H(4500, 3), hp=320)),
        ("Gentle swell", "Rocks slowly, side of the quay", fx(H(2500, -5), sway=[6, 13], width=1.2)),
    ],
    "scape-below-deck": [
        ("Bunk by the hull", "Water just the other side of the wood", fx(P(180, 4), lp=480, width=0.7)),
        ("Creaking timbers", "Ropes and planks brought forward", fx(P(900, 6, 0.7), H(2500, 5), hp=200)),
        ("Captain's cabin", "A bigger, woodier room", fx(P(350, 3), room="wood", wet=0.45)),
        ("Calm crossing", "Knocks softened, slow roll", fx(H(900, -9), sway=[5, 16])),
    ],
    "scape-underwater": [
        ("Deep dive", "Down where only the lows travel", fx(L(120, 4), lp=260)),
        ("Just below the surface", "More light, more bubbles", fx(P(900, 9, 0.7), H(1800, 8), hp=120)),
        ("Flooded cave", "Slow, dark echoes", fx(P(300, 3), room="cave", wet=0.55)),
        ("Drifting", "Rises and sinks with the current", fx(lp=900, sway=[6, 18], width=1.4)),
    ],
    # ── Rivers & lakes ──
    "scape-mountain-stream": [
        ("Cabin by the stream", "Running water beyond a log wall", fx(P(420, 4), lp=1200, room="wood", wet=0.3)),
        ("Meltwater", "Bright, cold and clear", fx(P(5000, 5), hp=500, width=1.2)),
        ("Mossy stones", "Warm and rounded, no sparkle", fx(L(300, 5), H(1600, -10))),
        ("Canyon", "The stream between high walls", fx(H(3000, -5), room="cave", wet=0.35, width=1.3)),
    ],
    "scape-forest-brook": [
        ("Behind the ferns", "A trickle with the edges softened", fx(P(600, 4), H(2200, -10))),
        ("Bamboo pipe", "Hollow, wooden and small", fx(P(780, 9, 2), hp=350, lp=2600, room="nook", wet=0.3)),
        ("Clear trickle", "Only the lightest water", fx(P(3500, 4), hp=900)),
        ("Footbridge", "Water passing underneath you", fx(P(350, 4), lp=1500, room="wood", wet=0.35, width=1.3)),
    ],
    "scape-thawing-creek": [
        ("Under the ice", "Dim, slow and blue", fx(P(380, 5, 1.2), lp=750, room="room", wet=0.35)),
        ("First thaw", "Fresh drops, brighter flow", fx(P(3000, 6), hp=450, width=1.3)),
        ("Woollen hat", "Winter water, ears covered", fx(L(300, 4), lp=1100, width=0.6)),
        ("Ice cavern", "Glassy echoes", fx(P(1800, 3), hp=250, room="hall", wet=0.5)),
    ],
    "color-blue-glass": [
        ("Boathouse", "Small waves under a wooden floor", fx(P(300, 4), lp=1100, room="wood", wet=0.45)),
        ("Far shore", "Barely there, for deep thinking", fx(L(250, 2), lp=650, width=1.4)),
        ("Sparkling", "Sunlight on the ripples", fx(P(3800, 6), hp=400)),
        ("Hammock", "Slow swings beside the water", fx(H(2500, -6), sway=[6, 10])),
    ],
    "scape-waterfall": [
        ("Behind the falls", "Inside the cave, looking out", fx(H(1800, -7), room="cave", wet=0.5)),
        ("Down the trail", "A soft roar through the trees", fx(L(250, 4), lp=700, width=1.2)),
        ("Mist on your face", "Fine spray, very little rumble", fx(P(5000, 3), hp=700, width=1.3)),
        ("Conversation cover", "A solid wall of water over voices", fx(P(1300, 5, 0.5), H(5000, -8))),
    ],
    "scape-garden-fountain": [
        ("Courtyard", "Water between four walls", fx(H(4000, -5), room="hall", wet=0.4)),
        ("From the study", "Through a half-open window", fx(P(500, 3), lp=1400, room="room", wet=0.2)),
        ("Fine spray", "Light, tinkling drops", fx(P(4200, 4), hp=900)),
        ("Stone basin", "Deeper splashes, no fizz", fx(L(350, 5), H(1700, -10))),
    ],
    "scape-lake-kayak": [
        ("Lying in the hull", "Water tapping under your back", fx(P(260, 5), lp=700, room="nook", wet=0.3)),
        ("Mirror lake", "Crisp paddle strokes, open air", fx(P(2300, 4), hp=280, width=1.4)),
        ("Reed bed", "Close, soft and sheltered", fx(L(250, 3), H(2200, -9), width=0.7)),
        ("Under the cliff", "Strokes echoing off the rock", fx(H(3200, -5), room="cave", wet=0.3)),
    ],
    # ── Forest & birds ──
    "scape-forest-morning": [
        ("Birds in the distance", "Song set back behind the stream", fx(P(3200, -7, 0.5), L(400, 4), room="wood", wet=0.35)),
        ("Bedroom window", "A quiet morning heard from indoors", fx(P(600, 3), lp=2200, room="nook", wet=0.25)),
        ("Clearing", "Open, bright and wide", fx(P(4000, 3), hp=300, width=1.5)),
        ("Stream side", "Mostly water, a little birdsong", fx(P(700, 5, 0.5), H(2300, -11))),
    ],
    "scape-dawn-chorus": [
        ("Curtains drawn", "Birdsong softened by fabric", fx(L(500, 4), lp=2600, room="nook", wet=0.25)),
        ("Woodland edge", "The chorus from further away", fx(H(4500, -8), room="wood", wet=0.5)),
        ("First light", "Clean and clear, no hum", fx(P(3500, 2), hp=1200, width=1.3)),
        ("Cathedral of trees", "Tall, slow echoes", fx(H(5000, -7), room="hall", wet=0.5)),
    ],
    "scape-old-trees": [
        ("Garden shed", "The birds from inside, door shut", fx(P(450, 4), lp=1500, room="wood", wet=0.25)),
        ("Across the lawn", "Faint and further off", fx(H(3000, -8), room="room", wet=0.4, width=1.4)),
        ("Top branches", "Light, airy and high up", fx(P(3500, 3), hp=700, width=1.3)),
        ("Siesta", "Warm, low and lazy", fx(L(350, 4), H(1700, -10), sway=[4, 15])),
    ],
    "scape-rainforest": [
        ("Mosquito net", "The jungle, one soft layer away", fx(P(600, 3), lp=2400, width=0.7)),
        ("Stilt house", "Wooden floor, green below", fx(P(350, 4), H(3500, -9), room="wood", wet=0.4)),
        ("Treetops", "High, bright and spread out", fx(P(4500, 3), hp=700, width=1.5)),
        ("Deep undergrowth", "Dense and dim", fx(L(400, 5), H(2000, -11))),
    ],
    # ── Wind ──
    "color-white-air": [
        ("Double glazing", "Only the body of the wind remains", fx(L(180, 3), lp=550, width=0.7)),
        ("Rustling crown", "Leaves up high, no rumble", fx(P(4200, 5), hp=600, width=1.3)),
        ("Big slow gusts", "Swells that come and go", fx(H(4000, -5), sway=[8, 20])),
        ("Garden room", "Trees outside, a calm room inside", fx(P(450, 3), lp=1700, room="room", wet=0.25)),
    ],
    "scape-mountain-pines": [
        ("Ranger's hut", "Pines beyond a timber wall", fx(P(300, 4), lp=1000, room="wood", wet=0.35)),
        ("On the ridge", "Thin, high mountain air", fx(P(2800, 4), hp=450, width=1.5)),
        ("Valley floor", "The deep breath of the forest", fx(L(160, 4), lp=500)),
        ("Needles", "A fine, dry hiss, gently rounded", fx(P(1800, 5, 0.7), hp=350, lp=5000)),
    ],
    "scape-tall-grass": [
        ("Lying down in it", "Close and sheltered from the gusts", fx(P(700, 4), hp=150, lp=2500, width=0.7)),
        ("Dry stalks", "Papery rustle, no low wind", fx(P(3800, 5), hp=700)),
        ("Farmhouse kitchen", "Fields beyond an open door", fx(P(350, 3), lp=1300, room="room", wet=0.3)),
        ("Rolling field", "Waves crossing the grass", fx(H(3500, -4), sway=[8, 16], width=1.4)),
    ],
    "scape-old-house-wind": [
        ("Under the blankets", "A faint, low moan", fx(L(150, 3), lp=350, width=0.6)),
        ("Up in the attic", "Draughts between the rafters", fx(P(900, 7, 1.2), hp=250, room="wood", wet=0.45)),
        ("Long corridor", "Wind at the far end of the hall", fx(H(1500, -5), room="hall", wet=0.5)),
        ("Chimney", "Hollow notes from the fireplace", fx(P(420, 9, 2.5), hp=180, lp=1500, room="nook", wet=0.3)),
    ],
    "scape-wind-chimes": [
        ("Two gardens away", "Chimes as a distant hint", fx(H(2500, -10), room="hall", wet=0.55)),
        ("Behind the blinds", "Soft tones, no sharp strikes", fx(P(500, 3), lp=1500, room="room", wet=0.25)),
        ("Temple porch", "Long tails in still air", fx(H(4000, -6), room="cave", wet=0.4)),
        ("Slow breeze", "Fades up and down", fx(H(3000, -7), sway=[7, 19])),
    ],
    # ── Night ──
    "scape-cricket-night": [
        ("Window cracked open", "Summer night from your desk", fx(P(900, 3), lp=3000, room="nook", wet=0.25)),
        ("Far meadow", "A soft shimmer on the horizon", fx(H(3000, -10), room="wood", wet=0.4, width=1.4)),
        ("Porch swing", "Slow sway in the warm air", fx(H(5000, -5), sway=[5, 12])),
        ("Low hum", "The night without the chirp", fx(L(500, 6), lp=1600)),
    ],
    "scape-frog-pond": [
        ("Other side of the hill", "A distant, friendly murmur", fx(H(2200, -9), room="hall", wet=0.45)),
        ("Bungalow", "Frogs beyond thin walls", fx(P(500, 5), lp=1800, room="room", wet=0.25)),
        ("Reeds", "Close to the water's edge", fx(P(1500, 4), hp=300, width=1.4)),
        ("Lullaby", "Rounded and drifting", fx(L(500, 5), H(1800, -10), sway=[6, 17])),
    ],
    "scape-owl-woods": [
        ("Tent flap closed", "Dim woods, soft calls", fx(P(450, 4), lp=1500, width=0.7)),
        ("Deep forest", "Calls echoing between the trunks", fx(H(3500, -6), room="hall", wet=0.45)),
        ("Clear night", "Sharp stars, crisp air", fx(P(2500, 4), hp=350, width=1.4)),
        ("Embers low", "Warm and hushed", fx(L(300, 4), H(1500, -9), room="nook", wet=0.2)),
    ],
    "scape-jungle-night": [
        ("Mosquito net", "Insects, one soft layer away", fx(P(700, 4), lp=2500, width=0.7)),
        ("River lodge", "Wooden rooms above the water", fx(P(400, 4), H(3000, -9), room="wood", wet=0.4)),
        ("Moonlit canopy", "Wide and high overhead", fx(P(3500, 3), hp=800, width=1.5)),
        ("Heavy air", "Slow, humid and low", fx(L(450, 6), lp=1700, sway=[4, 21])),
    ],
    # ── Fire & cabin ──
    "color-brown-earth": [
        ("Loft bed", "Fire below, rain above, both soft", fx(P(280, 4), lp=850, room="wood", wet=0.3)),
        ("Closer to the fire", "Crackle up front, less rain", fx(P(2200, 6, 0.9), L(250, -5), H(6000, -4))),
        ("Stone cottage", "Thick walls and a gentle echo", fx(H(2800, -7), room="hall", wet=0.3)),
        ("Nodding off", "Deep, dark and slow", fx(L(180, 4), lp=480, sway=[3, 18])),
    ],
    "scape-campfire-glow": [
        ("From inside the tent", "The fire through canvas", fx(P(400, 4), lp=1300, width=0.7)),
        ("Soft crackle", "The sharp pops smoothed away", fx(P(600, 3), H(2000, -10))),
        ("Canyon camp", "Snaps answered by the rock", fx(H(4500, -5), room="cave", wet=0.3)),
        ("Late embers", "A low, sleepy glow", fx(L(300, 6), lp=700)),
    ],
    "scape-wood-stove": [
        ("Stove door shut", "Muted ticks behind iron", fx(P(320, 5, 1.2), lp=800, room="nook", wet=0.3)),
        ("Armchair distance", "Across a small, warm room", fx(H(3000, -7), room="room", wet=0.4)),
        ("Dry kindling", "Bright, busy crackle", fx(P(3500, 5), hp=300)),
        ("Workshop", "A bigger, barer room", fx(P(700, 3), H(4500, -6), room="wood", wet=0.5)),
    ],
    "scape-hearth": [
        ("Great hall", "A fire in a very large room", fx(H(3500, -6), room="hall", wet=0.45)),
        ("Wool blanket", "Heavy, warm and close", fx(L(260, 5), lp=750, width=0.6)),
        ("Crackle only", "Snaps and ticks, no roar", fx(P(3000, 4), hp=700)),
        ("Behind the screen", "Pops softened, glow kept", fx(P(500, 3), H(1900, -9), room="nook", wet=0.2)),
    ],
    # ── Cafés ──
    "scape-corner-cafe": [
        ("Muffled chatter", "Voices with no words to follow", fx(L(200, 2), lp=520, room="room", wet=0.25)),
        ("Quiet corner table", "The room set back behind you", fx(H(2500, -8), room="wood", wet=0.4)),
        ("Headphones on", "Just enough company", fx(P(300, 3), lp=950, width=0.5)),
        ("Cups and steam", "Less talk, more clinks", fx(P(700, -9, 0.5), P(4500, 5), hp=300, width=1.3)),
    ],
    "scape-busy-bistro": [
        ("Upstairs from it all", "A warm hum through the floor", fx(L(200, 4), lp=380)),
        ("Muffled chatter", "Lively, but impossible to follow", fx(P(350, 3), lp=620, room="room", wet=0.2)),
        ("High ceilings", "Voices melting into the room", fx(H(3000, -7), room="hall", wet=0.55)),
        ("Kitchen pass", "Plates and cutlery forward", fx(P(600, -8, 0.5), P(3800, 4), hp=350)),
    ],
    "scape-village-pub": [
        ("Snug", "A small wooden room off the bar", fx(P(400, 3), lp=1100, room="wood", wet=0.35)),
        ("Muffled chatter", "Good company, no conversation", fx(L(220, 3), lp=500, room="nook", wet=0.25)),
        ("Beer garden", "The pub behind you, air above", fx(L(200, -5), H(2800, -4), width=1.5)),
        ("Last orders", "Low and winding down", fx(L(250, 4), H(1200, -10), sway=[4, 20])),
    ],
    # ── Study rooms ──
    "scape-reading-room": [
        ("Deep in the stacks", "Rows of books soak it all up", fx(P(300, 3), lp=900, width=0.7)),
        ("Domed reading room", "Every small sound floats", fx(H(4000, -5), room="hall", wet=0.55)),
        ("Thick carpet", "Chairs and footsteps rounded off", fx(L(250, 3), H(1500, -9), room="nook", wet=0.2)),
        ("Your own desk", "Pages and pens, close by", fx(P(3000, 4), hp=250, room="nook", wet=0.2)),
    ],
    "scape-old-bookshop": [
        ("Back room", "Among the boxes, door ajar", fx(P(320, 3), lp=850, room="room", wet=0.3)),
        ("Creaky floorboards", "Old wood, a little nearer", fx(P(450, 5, 1), H(3500, -7), room="wood", wet=0.35)),
        ("Muffled voices", "People, but never words", fx(L(200, 3), lp=480)),
        ("Sunlit front window", "Lighter and more open", fx(P(2800, 4), hp=280, width=1.4)),
    ],
    "scape-late-typing": [
        ("Desk across the room", "Someone else is working too", fx(H(2800, -8), room="room", wet=0.5)),
        ("Soft keys", "The clack taken out", fx(P(450, 4), lp=1300)),
        ("Muffled through the wall", "A faint, busy patter", fx(P(260, 5), lp=600, room="nook", wet=0.3)),
        ("Newsroom", "A larger, livelier space", fx(P(2200, 3), H(6000, -5), room="hall", wet=0.35)),
    ],
    "scape-pencil-paper": [
        ("Exam hall", "Quiet strokes in a big room", fx(H(5000, -5), room="hall", wet=0.4)),
        ("Soft lead", "Darker, smoother lines", fx(P(700, 4), H(2500, -10))),
        ("Fine point", "Light and precise", fx(P(4500, 4), hp=900)),
        ("Next desk over", "Just out of sight", fx(P(500, 3), lp=2000, room="room", wet=0.35)),
    ],
    "scape-old-clock": [
        ("Down the hallway", "Slow ticks, softly echoed", fx(H(2500, -8), room="hall", wet=0.4)),
        ("Under the pillow", "A muffled heartbeat", fx(L(200, 5), lp=500)),
        ("Wooden case", "Rounder and deeper", fx(P(380, 6, 1.2), H(3000, -9), room="wood", wet=0.25)),
        ("Clean tick", "Small, dry and clear", fx(P(2800, 4), hp=600)),
    ],
    "scape-open-office": [
        ("Meeting room door shut", "The office, one wall away", fx(P(280, 3), lp=600, room="nook", wet=0.25)),
        ("Speech blur", "Voices smoothed into a hum", fx(P(1600, -10, 0.5), L(250, 3), H(4500, -6))),
        ("Early shift", "Bigger room, fewer details", fx(H(2500, -7), room="hall", wet=0.4)),
        ("Busy keyboards", "Clicks and paper, less talk", fx(P(600, -6, 0.6), P(3500, 5), hp=350)),
    ],
    "scape-museum-hall": [
        ("Side gallery", "Footsteps from the next room", fx(P(350, 2), lp=950, room="hall", wet=0.45)),
        ("Marble", "Long, cool reflections", fx(H(4000, -4), hp=150, room="cave", wet=0.45)),
        ("After closing", "Almost nobody left", fx(L(200, 4), lp=450, width=1.2)),
        ("Bench in the corner", "Closer, drier and calmer", fx(P(700, 3), H(2800, -8), width=0.7)),
    ],
    # ── Trains, planes & roads ──
    "scape-night-train": [
        ("Top bunk", "Deep rhythm, curtains closed", fx(L(120, 4), lp=420, width=0.7)),
        ("Dining car", "Lighter, with a bit of room", fx(P(1500, 4), hp=180, room="room", wet=0.3)),
        ("Between carriages", "Louder rails, more metal", fx(P(2400, 6), P(500, 3), hp=140)),
        ("Long tunnel", "Rails echoing back", fx(H(2500, -6), room="cave", wet=0.4)),
    ],
    "scape-steam-railway": [
        ("Velvet compartment", "Soft seats, door closed", fx(P(300, 3), lp=800, room="nook", wet=0.2)),
        ("Open window", "Fresh air and iron wheels", fx(P(2600, 5), hp=220, width=1.3)),
        ("Down in the valley", "The train passing far away", fx(H(1500, -7), room="hall", wet=0.5)),
        ("Wooden carriage", "Knocks, creaks and warmth", fx(P(550, 5, 1), H(3000, -8), room="wood", wet=0.3)),
    ],
    "scape-window-seat": [
        ("Noise-cancelling", "Barely a breath of engine", fx(L(140, -8), lp=700, width=0.6)),
        ("Over the ocean", "Deep, steady and endless", fx(L(130, 4), lp=400)),
        ("Front row", "Airier, away from the engines", fx(P(2500, 4), hp=300)),
        ("Voice cover", "Fills in where people talk", fx(P(1000, 6, 0.5), H(4500, -6), hp=120)),
    ],
    "scape-night-drive": [
        ("Asleep in the back", "All hum, no road noise", fx(L(110, 4), lp=300)),
        ("Window down", "Rushing air and tyres", fx(P(2200, 7, 0.6), hp=280, width=1.3)),
        ("Mountain tunnel", "The road wraps around you", fx(H(2200, -5), room="cave", wet=0.35)),
        ("Empty highway", "Long, lazy waves", fx(H(1800, -7), sway=[5, 25])),
    ],
    "scape-ferry-crossing": [
        ("Car deck", "Steel walls all around", fx(P(260, 4), lp=1200, room="hall", wet=0.4)),
        ("Lounge seats", "The engine under a carpet", fx(L(130, 3), lp=380)),
        ("Out on deck", "Wake and wind, less engine", fx(P(2600, 5), hp=350, width=1.4)),
        ("Open sea", "Slow rise and fall", fx(H(2000, -7), sway=[7, 14])),
    ],
    "scape-city-metro": [
        ("Eyes closed", "The ride without the rattle", fx(L(150, 3), lp=600, width=0.7)),
        ("End of the platform", "Trains deep in the tunnel", fx(H(2000, -7), room="cave", wet=0.55)),
        ("Standing by the doors", "Rails and air, right there", fx(P(2300, 5), hp=200)),
        ("Flat above the line", "A rumble through the floor", fx(L(110, 5), lp=240)),
    ],
    # ── City ──
    "scape-sunday-park": [
        ("Far bench", "The park at arm's length", fx(H(2800, -8), room="room", wet=0.25, width=1.4)),
        ("Flat across the road", "Through a closed window", fx(P(350, 3), lp=850, room="nook", wet=0.25)),
        ("Birdsong first", "Leaves and birds, less city", fx(P(4000, 5), hp=900)),
        ("Picnic nap", "Warm, soft and hazy", fx(L(300, 4), H(1500, -9), sway=[4, 18])),
    ],
    "scape-city-rooftop": [
        ("Penthouse glass", "The city as a low hum", fx(L(150, 3), lp=420)),
        ("Water tower", "Streets echoing upward", fx(H(2500, -6), room="hall", wet=0.4)),
        ("Night air", "Thinner, higher, wider", fx(P(2400, 4), hp=350, width=1.5)),
        ("4 a.m.", "The slow pulse of an empty city", fx(L(200, 3), H(1300, -9), sway=[5, 26])),
    ],
    "scape-lantern-street": [
        ("Noodle bar", "The street from a warm counter", fx(P(400, 3), lp=1200, room="wood", wet=0.3)),
        ("Third floor", "The street, a few floors below you", fx(P(300, 2), lp=700, width=1.3)),
        ("Side alley", "Echoes between narrow walls", fx(H(3000, -6), room="hall", wet=0.45)),
        ("Street level", "Crisp, close and awake", fx(P(3000, 4), hp=250)),
    ],
    "scape-street-market": [
        ("Balcony above", "All the life, none of the words", fx(P(350, 3), lp=750, width=1.3)),
        ("Covered arcade", "Voices under an old roof", fx(H(3200, -6), room="hall", wet=0.5)),
        ("Shutter half down", "From inside a small shop", fx(P(500, 4), lp=1400, room="nook", wet=0.3)),
        ("Morning setup", "Lighter and further apart", fx(P(700, -6, 0.5), P(3500, 3), hp=400, width=1.4)),
    ],
    "scape-station-hall": [
        ("Waiting room", "Announcements behind a door", fx(P(320, 3), lp=750, room="room", wet=0.25)),
        ("Vaulted roof", "Everything turns into echo", fx(H(3000, -6), room="cave", wet=0.55)),
        ("Speech blur", "Voices smoothed into the hall", fx(P(1500, -10, 0.5), L(250, 3), H(5000, -5))),
        ("Ticket kiosk", "Snug behind the counter", fx(P(600, 4), lp=1600, width=0.5)),
    ],
    # ── Home & steady hum ──
    "scape-bedroom-fan": [
        ("Fan down the hall", "A faint, even whirr", fx(P(280, 3), lp=650, room="wood", wet=0.35)),
        ("On low", "Slower, darker, softer", fx(L(200, 4), lp=400)),
        ("Breezy", "More air, less motor", fx(P(2600, 5, 0.6), hp=400, width=1.3)),
        ("Turning side to side", "Sweeps slowly past you", fx(H(3000, -4), sway=[8, 9])),
    ],
    "scape-cool-air": [
        ("Hotel room", "Soft carpet, thick curtains", fx(P(260, 3), lp=800, width=0.7)),
        ("Server room", "Cool, dense and even", fx(P(800, 5, 0.6), H(4000, 3), hp=160)),
        ("Vent above", "Mostly air", fx(P(3000, 5, 0.6), hp=600)),
        ("Basement plant", "The machine two floors down", fx(L(130, 5), lp=260, room="room", wet=0.2)),
    ],
    "scape-laundry-day": [
        ("Kitchen door closed", "Slow turns in another room", fx(P(240, 4), lp=600, room="nook", wet=0.25)),
        ("Laundromat", "Tiles and a row of machines", fx(P(1200, 3), H(4500, -5), room="hall", wet=0.4)),
        ("Suds", "Water and splashes, less motor", fx(P(2500, 5), hp=500)),
        ("Downstairs neighbor", "A distant, steady tumble", fx(L(140, 5), lp=280)),
    ],
    "scape-sleepy-cat": [
        ("On your lap", "A deep, close rumble", fx(L(160, 7), lp=900, width=0.8)),
        ("End of the bed", "Soft and a little further off", fx(H(1800, -8), room="room", wet=0.3)),
        ("Ear to the fur", "Every breath and flutter", fx(P(1500, 6, 0.7), H(3500, 3), hp=90)),
        ("Slow dream", "Fades gently in and out", fx(L(200, 4), lp=600, sway=[5, 13])),
    ],
}

for _id, _list in PRESETS.items():
    assert len(_list) == 4 and len({p[0] for p in _list}) == 4, _id
