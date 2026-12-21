# aushadhi-drishti MCP server

Lets AI agents (Claude, ChatGPT, Gemini, Cursor or any MCP client) ask the open data behind the aushadhi-drishti map: access to medicines in India by state, district and pincode. It answers with the same code the map uses (`../src/analysis.js`), so the numbers match what people see. God's Eye View has an MCP server for the same reason: so agents can query the same picture.

Public, aggregate data only. Information only, not for treatment decisions.

## Tools

| Tool | What it answers |
|---|---|
| `india_overview` | Totals for India and every state: districts, population, Kendras, people per Kendra |
| `find_place` | A pincode, district, state or "lat, lon": its numbers and a link to it on the map |
| `rank_districts` | Districts in India or one state ranked by gap score, Kendras per lakh people and more |
| `nearby` | Health centres, pharmacies and hospitals within a radius of a point, and the nearest of each |
| `area_summary` | People, Kendras and outlets inside a polygon (district numbers shared out by area) |
| `data_sources` | Which sources went into the current build, and when |

## Set up

1. Get the code: `git clone https://github.com/falakpat3l/aushadhi-drishti.git`
2. Install: `cd aushadhi-drishti/drishti/mcp && npm install`
3. Add it to your MCP client. For Claude Desktop, in `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "aushadhi-drishti": {
      "command": "node",
      "args": ["/full/path/to/aushadhi-drishti/drishti/mcp/server.mjs"]
    }
  }
}
```

It reads the live map's data (https://falakpatel.com/aushadhi-drishti/data/) by default. To use a local build instead, set `DRISHTI_DATA` to the folder, for example `"env": { "DRISHTI_DATA": "/full/path/to/aushadhi-drishti/drishti/public/data" }`.

## Test

After `python pipeline/build.py` (in `drishti/`): `npm test` here starts the server on the local data and calls every tool once.

## Example questions for an agent

- Which districts of Bihar most need a new Jan Aushadhi Kendra?
- How many government health centres are within 5 km of 21.70, 72.99?
- How many people live per Kendra in pincode 392001's district?
