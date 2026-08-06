import type { CommandHandler, CommandResult, SimHost, SimService, SimulationWorld } from '../types';
import { getActiveHost } from '../world/worldQueries';

const line = (text: string, tone: CommandResult['lines'][number]['tone'] = 'normal') => ({ text, tone });

type ServiceDefinition = Omit<SimService, 'discovered'>;

const serviceCatalog: Record<string, ServiceDefinition[]> = {
  gateway: [{ port: 22, name: 'ssh', version: 'OpenSSH 9.3' }],
  node14: [{ port: 22, name: 'ssh', version: 'OpenSSH 9.3' }, { port: 443, name: 'https', version: 'nginx 1.24' }],
  node27: [{ port: 22, name: 'ssh', version: 'OpenSSH 8.9' }],
  nas31: [{ port: 445, name: 'smb', version: 'Samba 4.18' }],
  camera42: [{ port: 554, name: 'rtsp', version: 'simcam 2.0' }],
  db50: [{ port: 5432, name: 'postgres', version: 'PostgreSQL 15' }],
  app61: [{ port: 80, name: 'http', version: 'nginx 1.24' }, { port: 443, name: 'https', version: 'nginx 1.24' }],
  node72: [{ port: 22, name: 'ssh', version: 'OpenSSH 8.9' }],
  camera83: [{ port: 554, name: 'rtsp', version: 'simcam 2.1' }],
  archive90: [{ port: 22, name: 'ssh', version: 'OpenSSH 9.3' }],
};

const archiveSubnet = '10.0.16.0/24';

export const simulatedAddress = (host: SimHost): string => host.id === 'archive90' ? '10.0.16.90' : host.ip;

const inSubnet = (host: SimHost, subnet: string): boolean => {
  if (host.id === 'archive90') return subnet === archiveSubnet;
  const [network, prefix] = subnet.split('/');
  if (prefix !== '24') return false;
  return host.ip.startsWith(`${network.split('.').slice(0, 3).join('.')}.`);
};

const discoverHost = (host: SimHost): SimHost => ({
  ...host,
  discovered: true,
  services: (serviceCatalog[host.id] || host.services).map((service) => ({ ...service, discovered: true })),
});

const queryMatches = (host: SimHost, query: string): boolean => {
  const normalized = query.toLowerCase();
  const address = simulatedAddress(host);
  return host.id.toLowerCase() === normalized
    || host.hostname.toLowerCase() === normalized
    || host.ip === query
    || address === query
    || host.id.toLowerCase().startsWith(normalized)
    || host.hostname.toLowerCase().startsWith(normalized)
    || host.id.toLowerCase().endsWith(normalized)
    || host.hostname.toLowerCase().endsWith(normalized)
    || address.endsWith(`.${query}`);
};

export const matchingSimHosts = (world: SimulationWorld, query: string, discoveredOnly = true): SimHost[] =>
  Object.values(world.hosts)
    .filter((host) => (!discoveredOnly || host.discovered) && queryMatches(host, query))
    .sort((left, right) => left.id.localeCompare(right.id));

export const findSimHost = (world: SimulationWorld, query: string, discoveredOnly = true): SimHost | undefined => {
  const matches = matchingSimHosts(world, query, discoveredOnly);
  return matches.length === 1 ? matches[0] : undefined;
};

const hostFailure = (command: string, target: string) => line(`${command}: ${target}: host unreachable`, 'danger');

const scan: CommandHandler = {
  name: 'scan', aliases: ['nmap'], usage: 'scan [subnet|host|local]', summary: 'Discover simulated hosts and services.',
  execute: (args, context) => {
    const requested = args[0] === 'local' || !args[0] ? getActiveHost(context.world).subnet : args[0];
    const activeSubnet = context.world.routes.includes(requested) || requested === getActiveHost(context.world).subnet;
    const candidates = requested.includes('/')
      ? (activeSubnet ? Object.values(context.world.hosts).filter((host) => inSubnet(host, requested)) : [])
      : matchingSimHosts(context.world, requested, false);
    if (!candidates.length) return { world: context.world, lines: [line(`scan: ${requested}: no simulated hosts in route`, 'warning')] };

    const hosts = { ...context.world.hosts };
    for (const host of candidates) hosts[host.id] = discoverHost(host);
    const lines = candidates.flatMap((host) => {
      const discovered = hosts[host.id];
      return [line(`host ${discovered.hostname} ${simulatedAddress(discovered)} ${discovered.role}`, 'success'), ...discovered.services.map((service) => line(`  ${service.port}/tcp ${service.name} ${service.version}`))];
    });
    return { world: { ...context.world, hosts }, lines };
  },
};

const ping: CommandHandler = {
  name: 'ping', aliases: [], usage: 'ping <host>', summary: 'Report deterministic simulated latency.',
  execute: (args, context) => {
    const target = args[0];
    const host = target && findSimHost(context.world, target);
    if (!target || !host) return { world: context.world, lines: [hostFailure('ping', target || '')] };
    const address = simulatedAddress(host);
    return { world: context.world, lines: [line(`PING ${address} (simulated)`), line(`64 bytes from ${address}: time=1.4 ms`), line(`64 bytes from ${address}: time=1.6 ms`)] };
  },
};

const ports: CommandHandler = {
  name: 'ports', aliases: [], usage: 'ports <host>', summary: 'List discovered simulated services.',
  execute: (args, context) => {
    const target = args[0];
    const host = target && findSimHost(context.world, target);
    if (!target || !host) return { world: context.world, lines: [hostFailure('ports', target || '')] };
    const services = host.services.filter((service) => service.discovered);
    return { world: context.world, lines: services.length ? services.map((service) => line(`${service.port}/tcp ${service.name} ${service.version}`)) : [line(`ports: ${host.hostname}: no discovered services`, 'muted')] };
  },
};

const hosts: CommandHandler = {
  name: 'hosts', aliases: [], usage: 'hosts', summary: 'List discovered simulated hosts.',
  execute: (_args, context) => ({
    world: context.world,
    lines: Object.values(context.world.hosts).filter((host) => host.discovered).sort((left, right) => left.id.localeCompare(right.id)).map((host) => line(`${host.hostname} ${simulatedAddress(host)} ${host.role}`)),
  }),
};

const netstat: CommandHandler = {
  name: 'netstat', aliases: [], usage: 'netstat', summary: 'List simulated listeners and tunnels.',
  execute: (_args, context) => {
    const host = getActiveHost(context.world);
    const listeners = host.services.filter((service) => service.discovered).map((service) => line(`tcp LISTEN ${simulatedAddress(host)}:${service.port} ${service.name}`));
    const tunnels = context.world.routes.filter((route) => route !== host.subnet).map((route) => line(`tunnel ROUTE ${route} simulated`, 'info'));
    return { world: context.world, lines: [line('PROTO STATE ADDRESS SERVICE', 'muted'), ...listeners, ...tunnels] };
  },
};

const traceroute: CommandHandler = {
  name: 'traceroute', aliases: [], usage: 'traceroute <host>', summary: 'Trace literal simulated routes.',
  execute: (args, context) => {
    const target = args[0];
    const host = target && findSimHost(context.world, target);
    if (!target || !host) return { world: context.world, lines: [hostFailure('traceroute', target || '')] };
    return { world: context.world, lines: [line(`traceroute to ${simulatedAddress(host)} (simulated)`), ...context.world.routes.map((route, index) => line(`${index + 1} ${route} simulated`)), line(`${context.world.routes.length + 1} ${simulatedAddress(host)} ${host.hostname}`)] };
  },
};

const route: CommandHandler = {
  name: 'route', aliases: [], usage: 'route', summary: 'List literal simulated routes.',
  execute: (_args, context) => ({ world: context.world, lines: context.world.routes.map((entry) => line(`${entry} simulated`)) }),
};

const whois: CommandHandler = {
  name: 'whois', aliases: [], usage: 'whois <host>', summary: 'Read the local simulated registry.',
  execute: (args, context) => {
    const target = args[0];
    const host = target && findSimHost(context.world, target);
    if (!target || !host) return { world: context.world, lines: [line(`whois: ${target || ''}: no local simulated record`, 'warning')] };
    return { world: context.world, lines: [line('SIMULATED LOCAL REGISTRY', 'info'), line(`host: ${host.hostname}`), line(`address: ${simulatedAddress(host)}`), line(`role: ${host.role}`)] };
  },
};

const inspect: CommandHandler = {
  name: 'inspect', aliases: [], usage: 'inspect <host>', summary: 'Inspect discovered simulated metadata.',
  execute: (args, context) => {
    const target = args[0];
    const host = target && findSimHost(context.world, target);
    if (!target || !host) return { world: context.world, lines: [hostFailure('inspect', target || '')] };
    const credentials = Object.values(context.world.credentials).filter((credential) => credential.discovered && credential.hostId === host.id);
    return {
      world: context.world,
      lines: [line(`host ${host.hostname} ${simulatedAddress(host)} role=${host.role}`), ...host.services.filter((service) => service.discovered).map((service) => line(`service ${service.port}/${service.name} ${service.version}`)), ...credentials.map((credential) => line(`credential ${credential.id} user=${credential.username}`))],
    };
  },
};

export const networkCommands: CommandHandler[] = [scan, ping, ports, hosts, netstat, traceroute, route, whois, inspect];
