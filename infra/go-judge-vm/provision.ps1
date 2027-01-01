[CmdletBinding(SupportsShouldProcess = $true)]
param(
  [string]$ResourceGroup = "kgs-lms-prod-rg",
  [string]$Location = "centralindia",
  [string]$VnetName = "kgs-lms-vnet",
  [string]$SubnetName = "kgs-lms-compiler-subnet",
  [string]$SubnetPrefix = "10.0.2.0/24",
  [string]$BackendSubnetPrefix = "10.0.1.0/24",
  [string]$NsgName = "nsg-kgs-compiler",
  [string]$VmName = "vm-kgs-compiler",
  [string]$VmSize = "Standard_D2s_v5"
)

# DRY-RUN TEMPLATE: Review SKU availability & costs before running with explicit approval.
# NOTE: Standard_D2as_v5 reported NotAvailableForSubscription in centralindia; confirm available SKU first.
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Write-Host "Provision plan (NO CHANGES YET unless approved & executed):" -ForegroundColor Cyan
Write-Host "  RG=$ResourceGroup Location=$Location VNet=$VnetName Subnet=$SubnetName ($SubnetPrefix)"
Write-Host "  NSG=$NsgName allows TCP 443 ONLY from $BackendSubnetPrefix; denies TCP 5050"
Write-Host "  VM=$VmName Size=$VmSize Image=Ubuntu2404 Disk=64GB StandardSSD_LRS PublicIP=NONE"

if (-not $PSCmdlet.ShouldProcess("$ResourceGroup/$VmName", "Create private go-judge compiler VM and NSG")) {
  return
}

az network nsg create -g $ResourceGroup -n $NsgName -l $Location | Out-Null
az network nsg rule create -g $ResourceGroup --nsg-name $NsgName -n AllowBackendHttps `
  --priority 100 --direction Inbound --access Allow --protocol Tcp `
  --source-address-prefixes $BackendSubnetPrefix --destination-port-ranges 443 | Out-Null
az network nsg rule create -g $ResourceGroup --nsg-name $NsgName -n DenyDirectGoJudge `
  --priority 200 --direction Inbound --access Deny --protocol Tcp `
  --source-address-prefixes "*" --destination-port-ranges 5050 | Out-Null

az network vnet subnet create -g $ResourceGroup --vnet-name $VnetName -n $SubnetName `
  --address-prefixes $SubnetPrefix --network-security-group $NsgName | Out-Null

az vm create -g $ResourceGroup -n $VmName -l $Location `
  --image Ubuntu2404 --size $VmSize --public-ip-address "" `
  --vnet-name $VnetName --subnet $SubnetName --nsg "" `
  --os-disk-size-gb 64 --storage-sku StandardSSD_LRS `
  --admin-username azureuser --generate-ssh-keys
