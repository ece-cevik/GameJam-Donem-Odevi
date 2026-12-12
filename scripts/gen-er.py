import re,sys
s=open('prisma/schema.prisma').read()
models=dict(re.findall(r'model (\w+) \{(.*?)\n\}',s,re.S))
enums=set(re.findall(r'enum (\w+) \{',s))
out=["erDiagram"]
rels=[]
for m,body in models.items():
    fields=[]
    for line in body.strip().split('\n'):
        line=line.strip()
        if not line or line.startswith('//') or line.startswith('@@'): continue
        parts=line.split()
        if len(parts)<2: continue
        name,typ=parts[0],parts[1]
        base=typ.rstrip('?[]')
        if base in models:
            mrel=re.search(r'@relation\((?:"\w+",\s*)?fields:\s*\[(\w+)',line)
            if mrel:
                uniq = False
                fk=mrel.group(1)
                # one-to-one if fk is @unique
                if re.search(rf'^\s*{fk}\s+\S+.*@unique',body,re.M): uniq=True
                rels.append(f'  {base} ||--{"o|" if uniq else "o{"} {m} : "{name}"')
            continue
        t=base if base not in enums else "enum"
        key=" PK" if "@id" in line else (" FK" if re.search(rf'fields:\s*\[[^\]]*\b{name}\b',body) else (" UK" if "@unique" in line else ""))
        fields.append(f'    {t.replace("[]","")} {name}{key}')
    out.append(f'  {m} {{'); out+=fields; out.append('  }')
out+=sorted(set(rels))
print('\n'.join(out))
print(len(models),file=sys.stderr)
