# SPDX-License-Identifier: AGPL-3.0-or-later

include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-tomato-qos
PKG_VERSION:=1.0.0
PKG_RELEASE:=4
PKG_LICENSE:=AGPL-3.0-or-later

LUCI_TITLE:=LuCI support for Tomato QoS
LUCI_DEPENDS:=+luci-base +tomato-qos
LUCI_DESCRIPTION:=Native LuCI interface for Tomato-compatible traffic classification, shaping, monitoring, and bandwidth limiting.
LUCI_MAINTAINER:=Braulio Bhavamitra <braulio@brauliobo.org>
LUCI_MINIFY_JS:=0

include ../../luci.mk

# call BuildPackage - OpenWrt buildroot signature
