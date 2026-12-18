# Door & Key System Guide

How to make lockable doors and the keys that open them.

## How keys match doors

Every key has a **Lock Match ID** (by default its name made filename-safe, e.g. `gold key` → `gold_key`).
Doors and lockable bags pick a **key object** from a dropdown, and the exporter writes that key's Lock Match ID into the door or bag, so they always match.

---

## The quick way

1. In the **Room** tab, find the exit under **Exits & Doors** and click **Door**.
2. **Has Door?** → **Yes**, **State** → **Locked**.
3. In **Key**, choose **+ Create New Key...**. A key named after the door (e.g. "a gate key") is added to the Object Library and selected.
4. Click **Save Changes**, then **place the key** (see below).

## Using your own key

1. **Obj** tab → **+ New**, set **Category** to **Key**.
2. Give it an ID, short and long description. Optionally set a custom **Lock Match ID**.
3. Open the door editor and pick the key in the **Key** dropdown.

The same key can open any number of doors (and bags): just pick it on each one.

## Door options

* **Door ID**: the word players type (`open door`, `unlock gate`). If one room has two doors, give them different IDs — **Check Area** warns when they clash.
* **State**: open, closed, or locked (a locked door with no key can only be picked). The mudlib locks any door that has a key by default, so a *closed* or *open* door with a key is exported with `~ISTATE_LOCKED` to keep it unlocked.
* **Concealed**: the exit is hidden while the door is closed.
* **Custom Messages**: optional open / close / lock / unlock messages.
* **Doors Unpickable** (Room tab) applies to every door in that room.

The door is written into the room files on both sides of the exit (only the sides that have an exit, for one-way links).

## Placing the key

Creating a key doesn't put it in the game. Either:

* **Leave it in a room**: Obj tab → **Room Contents** → pick the key → **+**
* **Give it to a monster**: edit the monster → **Inventory** → pick the key → **+**

**Check Area** (File tab) warns about locked doors and bags whose key isn't placed anywhere.
