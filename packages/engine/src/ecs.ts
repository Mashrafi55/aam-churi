/**
 * ECS = Entity-Component-System, the way most game engines organise game objects.
 *
 *  - Entity:    just an id number ("thing #7"). It has no data by itself.
 *  - Component: a piece of plain data attached to an entity (position, velocity, health...).
 *  - System:    a function that runs every tick over all entities that have certain
 *               components ("move everything that has position + velocity").
 *
 * Why: instead of a big class hierarchy (Player extends Character extends Object...)
 * you mix and match data. A rocket and a player both get `pos` + `vel`, so the same
 * movement system moves both.
 *
 * `C` is a map of component name → component type, defined by the game, e.g.
 *   interface Components { pos: Vec2; hp: number }
 */
export type Entity = number;

type Stores<C> = { [K in keyof C]: Map<Entity, C[K]> };

export class World<C extends object> {
  private nextId = 1;
  readonly entities = new Set<Entity>();
  private stores = {} as Stores<C>;

  spawn(id?: Entity): Entity {
    const e = id ?? this.nextId;
    this.nextId = Math.max(this.nextId, e + 1);
    this.entities.add(e);
    return e;
  }

  despawn(e: Entity): void {
    this.entities.delete(e);
    for (const key in this.stores) this.stores[key].delete(e);
  }

  private store<K extends keyof C>(k: K): Map<Entity, C[K]> {
    return (this.stores[k] ??= new Map<Entity, C[K]>());
  }

  set<K extends keyof C>(e: Entity, k: K, value: C[K]): void {
    this.store(k).set(e, value);
  }

  get<K extends keyof C>(e: Entity, k: K): C[K] | undefined {
    return this.stores[k]?.get(e);
  }

  has(e: Entity, k: keyof C): boolean {
    return this.stores[k]?.has(e) ?? false;
  }

  remove(e: Entity, k: keyof C): void {
    this.stores[k]?.delete(e);
  }

  /**
   * All entities that have every listed component.
   * Returns [entity, {comp1, comp2...}] pairs. The component objects are the real
   * stored objects, so changing `c.pos.x` changes the world.
   */
  query<K extends keyof C>(...keys: K[]): Array<[Entity, Pick<C, K>]> {
    const out: Array<[Entity, Pick<C, K>]> = [];
    if (keys.length === 0) return out;
    // Loop over the smallest store: fewer checks.
    let smallest = this.store(keys[0]);
    for (const k of keys) if (this.store(k).size < smallest.size) smallest = this.store(k);
    outer: for (const e of smallest.keys()) {
      const comps = {} as Pick<C, K>;
      for (const k of keys) {
        const v = this.stores[k].get(e);
        if (v === undefined) continue outer;
        comps[k] = v;
      }
      out.push([e, comps]);
    }
    return out;
  }

  /** Every component of one entity, as a plain object (used for snapshots). */
  components(e: Entity): Partial<C> {
    const out: Partial<C> = {};
    for (const key in this.stores) {
      const v = this.stores[key].get(e);
      if (v !== undefined) out[key] = v;
    }
    return out;
  }
}
