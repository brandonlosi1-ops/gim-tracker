# Group Ironman Tracker

Tracks which PvM items our group owns, how long the missing ones take, and who wears what at each boss.

## For the team

1. **View:** open the site. No login is needed.
2. **Edit:** click **Unlock editing** and enter the team passcode. Your browser remembers it.
3. **Import your bank:** in RuneLite, install **Bank Memory**, open your bank, then right-click your bank in the plugin's side panel and copy the item data. On the site, go to **Team & import**, pick your name, paste, and click **Full update**.
4. **Got a drop?** Find it on **Items**, click **We got this**, then click who has it. For a part, such as an Odium shard, click the part name under the finished item. Use + and − to fix mistakes.
   **Items** is split into tabs: best in slot, untradeable best in slot, and not best in slot. To move an item, click its name and change **List**.
   To change how many you want of an item, click its name on **Items**. The default for all items is on **Team & import**.
5. **After your next bank import**, check **Team & import** for manual items that are now in the import, and clear them so they are not counted twice.
6. **Kill rates:** change kills per hour on **Time to get**, and raid times and points on **Raids**. Everyone sees the change.
7. **Gear:** pick a boss and team size. Player 1 gets the best gear. Use **Move up** to change the order.

Worn gear, inventories and group storage are not in a bank export, so add those with **We got this**.

## Updating game data

Everything is in the `data` folder. On GitHub, open a file, click the pencil, edit, then click **Commit changes**. The site updates in a minute or two.

| File | What it holds |
| --- | --- |
| `bosses.json` | Bosses, drop rates, default kill rates, slayer and quest needs |
| `raids.json` | Raid unique chances, weights, default times and points |
| `gear.json` | Best gear per boss, and the fallback order for each style |
| `items.json` | Every item: icon, slot, tradeable or not, how many one finished set needs |
| `variants.json` | Other names for the same item, and which items are built from which drops |

Data was taken from the OSRS Wiki (CC BY-NC-SA 3.0) and Wise Old Man on 15 December 2026.

`database.rules.json` holds the Firebase rules that let anyone read and only people with the passcode write.
