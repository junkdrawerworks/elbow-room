"""Writes js/ladder.js from ladder-pack.json:  python3 to_ladder.py"""
import json, os
here = os.path.dirname(os.path.abspath(__file__))
pack = json.load(open(os.path.join(here, 'ladder-pack.json')))
lines = ',\n'.join(f"  '{q['n']}{q['beds']}{q['sol']}|{q['hardest']}'" for q in pack)
src = open(os.path.join(here, '..', '..', 'js', 'ladder.js')).read()
head, rest = src.split('export const LADDER = [\n', 1)
tail = rest.split('\n];\n', 1)[1]
open(os.path.join(here, '..', '..', 'js', 'ladder.js'), 'w').write(f'{head}export const LADDER = [\n{lines},\n];\n{tail}')
