package com.shieldx.security.net;

import java.nio.charset.StandardCharsets;

/**
 * Lectura/escritura mínima de paquetes IPv4/UDP con consultas DNS,
 * lo justo para un filtro DNS sobre la interfaz TUN de la VPN.
 */
final class DnsPacket {

    final byte[] srcIp = new byte[4];
    final byte[] dstIp = new byte[4];
    int srcPort;
    int dstPort;
    byte[] dns;          // payload DNS
    String qname;        // dominio consultado (minúsculas)
    int qtype;

    /** @return null si no es una consulta DNS IPv4/UDP válida. */
    static DnsPacket parse(byte[] b, int len) {
        if (len < 28 || (b[0] >> 4 & 0xF) != 4) return null;
        int ihl = (b[0] & 0xF) * 4;
        if (ihl < 20 || len < ihl + 8 + 12 || (b[9] & 0xFF) != 17) return null;
        DnsPacket p = new DnsPacket();
        System.arraycopy(b, 12, p.srcIp, 0, 4);
        System.arraycopy(b, 16, p.dstIp, 0, 4);
        p.srcPort = (b[ihl] & 0xFF) << 8 | (b[ihl + 1] & 0xFF);
        p.dstPort = (b[ihl + 2] & 0xFF) << 8 | (b[ihl + 3] & 0xFF);
        if (p.dstPort != 53) return null;
        int udpLen = (b[ihl + 4] & 0xFF) << 8 | (b[ihl + 5] & 0xFF);
        int payload = Math.min(udpLen - 8, len - ihl - 8);
        if (payload < 12) return null;
        p.dns = new byte[payload];
        System.arraycopy(b, ihl + 8, p.dns, 0, payload);
        if (!p.parseQuestion()) return null;
        return p;
    }

    private boolean parseQuestion() {
        int qd = (dns[4] & 0xFF) << 8 | (dns[5] & 0xFF);
        if (qd < 1) return false;
        StringBuilder sb = new StringBuilder();
        int i = 12;
        while (i < dns.length) {
            int l = dns[i] & 0xFF;
            if (l == 0) { i++; break; }
            if ((l & 0xC0) != 0 || i + 1 + l > dns.length) return false;
            if (sb.length() > 0) sb.append('.');
            sb.append(new String(dns, i + 1, l, StandardCharsets.US_ASCII));
            i += 1 + l;
        }
        if (i + 4 > dns.length || sb.length() == 0) return false;
        qtype = (dns[i] & 0xFF) << 8 | (dns[i + 1] & 0xFF);
        qname = sb.toString().toLowerCase(java.util.Locale.ROOT);
        questionEnd = i + 4;
        return true;
    }

    private int questionEnd;

    /** Respuesta NXDOMAIN para un dominio bloqueado. */
    byte[] blockedResponse() {
        byte[] r = new byte[questionEnd];
        System.arraycopy(dns, 0, r, 0, questionEnd);
        int rd = dns[2] & 0x01;
        r[2] = (byte) (0x80 | rd);       // QR=1, RD copiado
        r[3] = (byte) (0x80 | 0x03);     // RA=1, RCODE=3 (NXDOMAIN)
        r[6] = r[7] = r[8] = r[9] = r[10] = r[11] = 0;
        return wrap(r);
    }

    /** Envuelve una respuesta DNS en IPv4/UDP con origen y destino invertidos. */
    byte[] wrap(byte[] dnsResponse) {
        int total = 20 + 8 + dnsResponse.length;
        byte[] out = new byte[total];
        out[0] = 0x45;
        out[2] = (byte) (total >> 8);
        out[3] = (byte) total;
        out[6] = 0x40;                    // DF
        out[8] = 64;                      // TTL
        out[9] = 17;                      // UDP
        System.arraycopy(dstIp, 0, out, 12, 4);
        System.arraycopy(srcIp, 0, out, 16, 4);
        int sum = 0;
        for (int i = 0; i < 20; i += 2) sum += (out[i] & 0xFF) << 8 | (out[i + 1] & 0xFF);
        while ((sum >> 16) != 0) sum = (sum & 0xFFFF) + (sum >> 16);
        int cks = ~sum & 0xFFFF;
        out[10] = (byte) (cks >> 8);
        out[11] = (byte) cks;
        out[20] = (byte) (dstPort >> 8);
        out[21] = (byte) dstPort;
        out[22] = (byte) (srcPort >> 8);
        out[23] = (byte) srcPort;
        int udpLen = 8 + dnsResponse.length;
        out[24] = (byte) (udpLen >> 8);
        out[25] = (byte) udpLen;
        // checksum UDP = 0 (opcional en IPv4)
        System.arraycopy(dnsResponse, 0, out, 28, dnsResponse.length);
        return out;
    }
}
