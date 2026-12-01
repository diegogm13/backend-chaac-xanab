import { CacheService } from '../cache/cache.service';
import { Channel3Service, NIKE } from '../channel3/channel3.service';
import { BusquedaService } from './busqueda.service';

/** Respuesta de Channel3 con productos de varias marcas y varias tiendas. */
function respuestaChannel3() {
  const oferta = (domain: string, price: number) => ({
    domain, url: `https://www.${domain}/p/1`, availability: 'InStock', price: { price, currency: 'USD' },
  });
  return {
    products: [
      { id: 'n1', title: 'Nike Pegasus 41', brands: [{ name: 'Nike' }], images: [], offers: [oferta('zappos.com', 120), oferta('nike.com', 140)] },
      { id: 'j1', title: 'Air Jordan 1 Mid', brands: [{ name: 'Jordan' }], images: [], offers: [oferta('nike.com', 125)] },
      { id: 'a1', title: 'Adidas Ultraboost', brands: [{ name: 'Adidas' }], images: [], offers: [oferta('adidas.com', 180)] },
      { id: 'n2', title: 'Nike Revolution 7', brands: [{ name: 'Nike' }], images: [], offers: [oferta('footlocker.com', 70)] },
    ],
  };
}

describe('Búsqueda con respaldo en Nike', () => {
  let fetchOriginal: typeof fetch;
  let cuerpos: any[];

  beforeEach(() => {
    fetchOriginal = global.fetch;
    cuerpos = [];
    global.fetch = jest.fn(async (_url: any, init: any) => {
      cuerpos.push(JSON.parse(init.body));
      return new Response(JSON.stringify(respuestaChannel3()), { status: 200 });
    }) as any;
  });
  afterEach(() => { global.fetch = fetchOriginal; });

  const channel3 = () => new Channel3Service({ get: () => 'llave-de-prueba' } as any, new CacheService());

  it('con la marca Nike consulta "Nike <q>", descarta otras marcas y prefiere la oferta de nike.com', async () => {
    const r = await channel3().search('pegasus', 12, { marca: NIKE });
    expect(cuerpos[0].query).toBe('Nike pegasus');
    expect(r.map((p) => p.name)).toEqual(['Nike Pegasus 41', 'Air Jordan 1 Mid', 'Nike Revolution 7']);
    expect(r[0].retailer).toBe('nike.com'); // aunque zappos sea más barato, gana la tienda oficial
    expect(r[2].retailer).toBe('footlocker.com'); // sin oferta en nike.com se usa la mejor disponible
  });

  it('sin marca se comporta como antes (todas las marcas, la oferta más barata)', async () => {
    const r = await channel3().search('pegasus');
    expect(cuerpos[0].query).toBe('pegasus');
    expect(r).toHaveLength(4);
    expect(r[0].retailer).toBe('zappos.com');
  });

  it('sin productos propios devuelve resultados de Nike y el buscador oficial; con propios no consulta Nike', async () => {
    const es = { estaDisponible: jest.fn().mockResolvedValue(true), buscar: jest.fn().mockResolvedValue([]) };
    const productos = { buscarPorTermino: jest.fn().mockResolvedValue([]) };
    const c3 = { search: jest.fn().mockResolvedValue([{ name: 'Nike Pegasus 41' }]) };
    const svc = new BusquedaService(productos as any, c3 as any, es as any);

    const sinPropios = await svc.buscar('pegasus 41');
    expect(c3.search).toHaveBeenCalledWith('pegasus 41', 12, { marca: NIKE });
    expect(sinPropios.officialSearchUrl).toBe('https://www.nike.com/mx/w?q=pegasus%2041');
    expect(sinPropios.externalProducts).toHaveLength(1);

    c3.search.mockClear();
    productos.buscarPorTermino.mockResolvedValue([{ id: 'p1', name: 'Nike Cortez' }]);
    const conPropios = await svc.buscar('cortez');
    expect(conPropios.ownProducts).toHaveLength(1);
    expect(conPropios.officialSearchUrl).toBeUndefined();
    expect(c3.search).not.toHaveBeenCalled();
  });
});
